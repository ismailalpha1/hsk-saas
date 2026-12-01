import { NextRequest, NextResponse } from "next/server";
import {
  createEmailMarketingAdminClient,
  EmailMarketingConfigError,
  resolveEmailMarketingProvider,
  type ProviderWebhookEvent,
} from "@/lib/server/email-marketing";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const validEmail = (email: string) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1_000_000) return json({ error: "Webhook payload is too large." }, 413);

  try {
    const provider = await resolveEmailMarketingProvider();
    if (!provider) return json({ error: "No email provider adapter is configured." }, 503);
    const rawBody = await request.text();
    if (rawBody.length > 1_000_000) return json({ error: "Webhook payload is too large." }, 413);
    if (!await provider.verifyWebhook(rawBody, request.headers)) {
      return json({ error: "Webhook signature verification failed." }, 401);
    }

    const events = await provider.parseWebhook(rawBody, request.headers);
    if (!Array.isArray(events) || events.length > 100 || !events.every(isValidEvent)) {
      return json({ error: "Webhook event batch is invalid." }, 400);
    }

    const supabase = createEmailMarketingAdminClient();
    let accepted = 0;
    for (const event of events) {
      let leadId: string | null = null;
      if (event.messageId) {
        const { data: job, error } = await supabase.from("email_marketing_outbox")
          .select("lead_id")
          .eq("provider_id", provider.id)
          .eq("provider_message_id", event.messageId)
          .maybeSingle();
        if (error) throw error;
        leadId = job?.lead_id ?? null;
      }

      const { error: insertError } = await supabase.from("email_marketing_provider_events").insert({
        provider_id: provider.id,
        provider_event_id: event.eventId,
        event_type: event.type,
        provider_message_id: event.messageId ?? null,
        lead_id: leadId,
        occurred_at: event.occurredAt,
      });
      if (insertError?.code === "23505") continue;
      if (insertError) throw insertError;

      if (event.messageId && leadId) {
        const allowedStatuses = event.type === "clicked"
          ? ["sent", "delivered", "clicked"]
          : event.type === "delivered"
            ? ["sent", "delivered"]
            : event.type === "bounced"
              ? ["sent", "delivered"]
              : [];
        if (allowedStatuses.length) {
          const nextStatus = event.type === "bounced" ? "failed" : event.type;
          const { error } = await supabase.from("email_marketing_outbox")
            .update({ status: nextStatus, updated_at: new Date().toISOString() })
            .eq("provider_id", provider.id)
            .eq("provider_message_id", event.messageId)
            .in("status", allowedStatuses);
          if (error) throw error;
        }
      }

      if (event.type === "unsubscribed" && event.recipientEmail && validEmail(event.recipientEmail)) {
        const { error } = await supabase.rpc("unsubscribe_email_marketing_by_email", {
          p_email: event.recipientEmail.trim().toLowerCase(),
        });
        if (error) throw error;
      }
      accepted++;
    }
    return json({ accepted });
  } catch (error) {
    if (error instanceof EmailMarketingConfigError) return json({ error: error.message }, 503);
    console.error("Email marketing webhook processing failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return json({ error: "Could not process webhook events." }, 500);
  }
}

function isValidEvent(event: ProviderWebhookEvent): boolean {
  if (!event || typeof event !== "object"
    || typeof event.eventId !== "string" || event.eventId.length < 1 || event.eventId.length > 255
    || !["delivered", "clicked", "bounced", "unsubscribed"].includes(event.type)
    || typeof event.occurredAt !== "string" || !Number.isFinite(Date.parse(event.occurredAt))) {
    return false;
  }
  if (event.messageId !== undefined && (typeof event.messageId !== "string" || event.messageId.length > 255)) {
    return false;
  }
  if (event.type !== "unsubscribed" && !event.messageId) return false;
  if (event.type === "unsubscribed" && typeof event.recipientEmail !== "string") return false;
  return event.recipientEmail === undefined
    || (typeof event.recipientEmail === "string" && validEmail(event.recipientEmail));
}
