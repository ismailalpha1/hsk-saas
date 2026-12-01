import { NextRequest, NextResponse } from "next/server";
import {
  createEmailMarketingAdminClient,
  isAuthorizedCronRequest,
} from "@/lib/server/email-marketing";

type NurtureStep = { templateKey: string; delayMinutes: number };

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Could not read the request body." }, { status: 400 });
  }
  if (rawBody.length > 16_384) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }
  let input: unknown;
  try {
    input = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "Invalid nurture schedule." }, { status: 400 });
  }

  const body = input as Record<string, unknown>;
  const leadId = typeof body.leadId === "string" ? body.leadId : "";
  const sequenceKey = typeof body.sequenceKey === "string" ? body.sequenceKey : "";
  const steps = body.steps;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(leadId)
    || !/^[a-zA-Z0-9_-]{1,80}$/.test(sequenceKey)
    || !Array.isArray(steps) || steps.length < 1 || steps.length > 10
    || !steps.every(isNurtureStep)) {
    return NextResponse.json({ error: "Invalid nurture schedule." }, { status: 400 });
  }

  try {
    const supabase = createEmailMarketingAdminClient();
    const now = Date.now();
    const scheduledIds: string[] = [];
    for (const [index, step] of steps.entries()) {
      const { data, error } = await supabase.rpc("schedule_email_marketing_nurture", {
        p_lead_id: leadId,
        p_sequence_key: sequenceKey,
        p_sequence_step: index,
        p_template_key: step.templateKey,
        p_scheduled_for: new Date(now + step.delayMinutes * 60_000).toISOString(),
      });
      if (error) throw error;
      if (typeof data === "string") scheduledIds.push(data);
    }

    return NextResponse.json({
      scheduled: scheduledIds.length,
      skipped: steps.length - scheduledIds.length,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not schedule email nurture.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json({ error: "Could not schedule nurture emails." }, { status: 500 });
  }
}

function isNurtureStep(value: unknown): value is NurtureStep {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const step = value as Record<string, unknown>;
  return typeof step.templateKey === "string"
    && /^[a-zA-Z0-9_-]{1,100}$/.test(step.templateKey)
    && Number.isInteger(step.delayMinutes)
    && Number(step.delayMinutes) >= 0
    && Number(step.delayMinutes) <= 525_600;
}
