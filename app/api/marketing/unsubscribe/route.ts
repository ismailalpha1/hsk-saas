import { NextRequest, NextResponse } from "next/server";
import { createEmailMarketingAdminClient, hashUnsubscribeToken } from "@/lib/server/email-marketing";

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1024) {
    return NextResponse.json({ error: "Unsubscribe request is too large." }, { status: 413 });
  }
  const rawBody = await request.text();
  if (rawBody.length > 1024) {
    return NextResponse.json({ error: "Unsubscribe request is too large." }, { status: 413 });
  }
  const token = new URLSearchParams(rawBody).get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
    return NextResponse.json({ error: "This unsubscribe link is invalid or expired." }, { status: 400 });
  }

  try {
    const supabase = createEmailMarketingAdminClient();
    const { data, error } = await supabase.rpc("unsubscribe_email_marketing", {
      p_token_hash: hashUnsubscribeToken(token),
    });
    if (error) {
      console.error("Could not update email marketing consent.", error.message);
      return NextResponse.json({ error: "Could not update your preferences. Please try again later." }, { status: 500 });
    }

    const result = data === true ? "updated" : "invalid";
    return NextResponse.redirect(new URL(`/unsubscribe?result=${result}`, request.url), {
      status: 303,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Unexpected unsubscribe request failure.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json({ error: "Could not update your preferences. Please try again later." }, { status: 500 });
  }
}
