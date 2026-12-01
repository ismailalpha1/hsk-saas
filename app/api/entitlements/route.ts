import { NextRequest, NextResponse } from "next/server";
import { isFeatureKey } from "@/lib/entitlements";
import { checkFeatureAccess, EntitlementCheckError } from "@/lib/server/entitlements";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: NextRequest) {
  const feature = request.nextUrl.searchParams.get("feature");
  if (!isFeatureKey(feature)) {
    return json({ error: "Unknown feature." }, 400);
  }

  const authorization = request.headers.get("authorization");
  const tokenMatch = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!tokenMatch || tokenMatch[1].length > 8192) {
    return json({ error: "A bearer access token is required." }, 401);
  }

  try {
    const result = await checkFeatureAccess(tokenMatch[1], feature);
    return json({ feature, allowed: result.allowed });
  } catch (error) {
    if (error instanceof EntitlementCheckError) {
      return json({ error: error.message }, error.status);
    }
    console.error("Unexpected feature entitlement check failure.", error);
    return json({ error: "Could not check feature access." }, 500);
  }
}
