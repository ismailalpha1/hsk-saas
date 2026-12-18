import { NextRequest, NextResponse } from "next/server";
import { isIP } from "node:net";
import { isMarketingLocale, isMarketingOptIn, normalizeLeadEmail } from "@/lib/email-marketing";
import {
  createEmailMarketingAdminClient,
  EmailMarketingConfigError,
  getLeadRateLimitBucketKey,
} from "@/lib/server/email-marketing";

const response = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const ALLOWED_TAGS = new Set(["starter-pack", "beginner", "hsk1", "homepage"]);

export async function POST(request: NextRequest) {
  if (process.env.XUEVIA_MARKETING_CAPTURE_ENABLED !== "true") {
    return response({ error: "Lead capture is not enabled yet." }, 503);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return response({ error: "Could not read the request body." }, 400);
  }
  if (rawBody.length > 4096) return response({ error: "Request is too large." }, 413);

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return response({ error: "A valid JSON request body is required." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return response({ error: "Invalid request." }, 400);
  }

  const input = body as Record<string, unknown>;
  if (typeof input.website === "string" && input.website.length > 0) {
    return response({ accepted: true, deliveryStatus: "pending_configuration" }, 202);
  }

  const email = normalizeLeadEmail(input.email);
  if (!email) {
    return response({ error: "Enter a valid email address." }, 400);
  }
  if (typeof input.marketingConsent !== "boolean") {
    return response({ error: "Choose whether to receive optional marketing emails." }, 400);
  }
  const locale = isMarketingLocale(input.locale)
    ? input.locale
    : "en";
  const tags = Array.isArray(input.tags)
    ? [...new Set(input.tags.filter((tag): tag is string => typeof tag === "string" && ALLOWED_TAGS.has(tag)))]
    : [];
  const safeTags = [...new Set(["starter-pack", "homepage", ...tags])].slice(0, 8);

  try {
    const supabase = createEmailMarketingAdminClient();
    const ip = process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for") : null;
    if (!ip || !isIP(ip)) {
      return response({ error: "Lead capture is not available from this network." }, 503);
    }
    const now = Date.now();
    const windowMilliseconds = 15 * 60_000;
    const windowStart = new Date(Math.floor(now / windowMilliseconds) * windowMilliseconds).toISOString();
    const { data: allowed, error: rateLimitError } = await supabase.rpc(
      "consume_email_marketing_lead_rate_limit",
      {
        p_bucket_key: getLeadRateLimitBucketKey(ip),
        p_window_start: windowStart,
        p_limit: 5,
      },
    );
    if (rateLimitError) {
      console.error("Could not check the email lead rate limit.", rateLimitError.message);
      return response({ error: "Could not save your request. Please try again later." }, 503);
    }
    if (allowed !== true) return response({ error: "Please wait before submitting another request." }, 429);

    const { error } = await supabase.rpc("capture_email_marketing_lead", {
      p_email: email,
      p_locale: locale,
      p_source: "homepage_starter_pack",
      p_tags: safeTags,
      p_marketing_consent: isMarketingOptIn(input.marketingConsent),
      p_consent_policy_version: "marketing-consent-v1",
    });
    if (error) {
      console.error("Could not save an email marketing lead.", error.message);
      return response({ error: "Could not save your request. Please try again later." }, 503);
    }

    return response({ accepted: true, deliveryStatus: "pending_configuration" }, 202);
  } catch (error) {
    if (error instanceof EmailMarketingConfigError) {
      return response({ error: "Email requests are not configured yet." }, 503);
    }
    console.error("Unexpected email marketing lead capture failure.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return response({ error: "Could not save your request. Please try again later." }, 500);
  }
}
