import { NextRequest, NextResponse } from "next/server";
import { canSendMarketingNurture } from "@/lib/email-marketing";
import {
  createEmailMarketingAdminClient,
  EmailMarketingConfigError,
  getStarterPackUrl,
  getUnsubscribeToken,
  getUnsubscribeUrl,
  hashUnsubscribeToken,
  isAuthorizedCronRequest,
  resolveEmailMarketingProvider,
} from "@/lib/server/email-marketing";

type DueJob = {
  job_id: string;
  lead_id: string;
  recipient_email: string;
  locale: "en" | "fr" | "ar";
  tags: string[];
  job_kind: "starter_pack" | "nurture" | "unsubscribe" | "exit_nurture" | "sync_marketing_contact";
  template_key: string | null;
  sequence_key: string | null;
  idempotency_key: string;
  attempt_count: number;
};

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) return json({ error: "Unauthorized." }, 401);

  try {
    const starterPackUrl = getStarterPackUrl();
    const provider = await resolveEmailMarketingProvider();
    if (!provider) return json({ error: "No email provider adapter is configured." }, 503);
    const supabase = createEmailMarketingAdminClient();
    const { data: jobs, error } = await supabase.rpc("claim_due_email_marketing_jobs", { p_limit: 25 });
    if (error) {
      console.error("Could not claim due email marketing jobs.", error.message);
      return json({ error: "Could not load queued email jobs." }, 500);
    }

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    for (const job of (jobs ?? []) as DueJob[]) {
      try {
        const { data: currentJob, error: currentJobError } = await supabase
          .from("email_marketing_outbox")
          .select("status")
          .eq("id", job.job_id)
          .maybeSingle();
        if (currentJobError) throw currentJobError;
        if (currentJob?.status !== "processing") {
          skipped++;
          continue;
        }

        if (job.job_kind === "nurture" || job.job_kind === "sync_marketing_contact") {
          const { data: subscription, error: subscriptionError } = await supabase
            .from("email_marketing_subscriptions")
            .select("status")
            .eq("lead_id", job.lead_id)
            .maybeSingle();
          if (subscriptionError) throw subscriptionError;
          let eligible = subscription?.status === "subscribed";
          if (job.job_kind === "nurture") {
            const { data: lead, error: leadError } = await supabase.from("email_marketing_leads")
              .select("registered_at")
              .eq("id", job.lead_id)
              .maybeSingle();
            if (leadError) throw leadError;
            eligible = canSendMarketingNurture(
              subscription?.status ?? null,
              lead?.registered_at ?? null,
            );
          }
          if (!eligible) {
            const { error: cancelError } = await supabase.from("email_marketing_outbox")
              .update({ status: "cancelled", updated_at: new Date().toISOString() })
              .eq("id", job.job_id)
              .eq("status", "processing");
            if (cancelError) throw cancelError;
            skipped++;
            continue;
          }
        }

        if (job.job_kind === "starter_pack") {
          const result = await provider.sendTransactional({
            to: job.recipient_email,
            locale: job.locale,
            templateKey: job.template_key ?? "starter-pack-v1",
            variables: { starterPackUrl },
            idempotencyKey: job.idempotency_key,
          });
          await markSent(supabase, provider.id, job, result.messageId);
        } else if (job.job_kind === "nurture") {
          if (!job.template_key) throw new Error("Nurture job has no email template key.");
          const unsubscribeToken = getUnsubscribeToken(job.lead_id);
          const unsubscribeUrl = getUnsubscribeUrl(job.lead_id);
          await saveUnsubscribeToken(supabase, job.lead_id, unsubscribeToken);
          const result = await provider.sendMarketing({
            to: job.recipient_email,
            locale: job.locale,
            templateKey: job.template_key,
            variables: { sequenceKey: job.sequence_key ?? "" },
            unsubscribeUrl,
            idempotencyKey: job.idempotency_key,
          });
          await markSent(supabase, provider.id, job, result.messageId);
        } else if (job.job_kind === "sync_marketing_contact") {
          const unsubscribeToken = getUnsubscribeToken(job.lead_id);
          const unsubscribeUrl = getUnsubscribeUrl(job.lead_id);
          await saveUnsubscribeToken(supabase, job.lead_id, unsubscribeToken);
          await provider.syncMarketingContact({
            email: job.recipient_email,
            locale: job.locale,
            tags: job.tags,
            unsubscribeUrl,
            idempotencyKey: job.idempotency_key,
          });
          await markSent(supabase, provider.id, job);
        } else if (job.job_kind === "unsubscribe") {
          await provider.unsubscribeMarketingContact(job.recipient_email, job.idempotency_key);
          await markSent(supabase, provider.id, job);
        } else {
          await provider.exitNurtureSequence(job.recipient_email, job.idempotency_key);
          await markSent(supabase, provider.id, job);
        }
        sent++;
      } catch (error) {
        failed++;
        console.error("Email marketing job failed.", {
          jobId: job.job_id,
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        const delayMinutes = Math.min(60, 2 ** Math.min(job.attempt_count, 6));
        const { error: updateError } = await supabase.from("email_marketing_outbox")
          .update({
            status: job.attempt_count >= 5 ? "failed" : "queued",
            scheduled_for: new Date(Date.now() + delayMinutes * 60_000).toISOString(),
            last_error: error instanceof Error ? error.message.slice(0, 500) : "Unknown email delivery error.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.job_id)
          .eq("status", "processing");
        if (updateError) console.error("Could not record email marketing job failure.", {
          jobId: job.job_id,
          error: updateError.message,
        });
      }
    }

    return json({ claimed: jobs?.length ?? 0, sent, skipped, failed }, failed ? 207 : 200);
  } catch (error) {
    if (error instanceof EmailMarketingConfigError) return json({ error: error.message }, 503);
    console.error("Unexpected email marketing dispatch failure.", error);
    return json({ error: "Could not dispatch email jobs." }, 500);
  }
}

async function saveUnsubscribeToken(
  supabase: ReturnType<typeof createEmailMarketingAdminClient>,
  leadId: string,
  token: string,
) {
  const { data, error } = await supabase.from("email_marketing_subscriptions")
    .update({ unsubscribe_token_hash: hashUnsubscribeToken(token), updated_at: new Date().toISOString() })
    .eq("lead_id", leadId)
    .eq("status", "subscribed")
    .select("lead_id")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const { data: subscription, error: readError } = await supabase.from("email_marketing_subscriptions")
      .select("unsubscribe_token_hash")
      .eq("lead_id", leadId)
      .eq("status", "subscribed")
      .maybeSingle();
    if (readError) throw readError;
    if (!subscription) throw new Error("Marketing consent is no longer active.");
  }
}

async function markSent(
  supabase: ReturnType<typeof createEmailMarketingAdminClient>,
  providerId: string,
  job: DueJob,
  providerMessageId?: string,
) {
  const { data, error } = await supabase.from("email_marketing_outbox")
    .update({
      status: "sent",
      provider_id: providerId,
      provider_message_id: providerMessageId ?? null,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.job_id)
    .eq("status", "processing")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The email job stopped processing before its delivery result was recorded.");
}
