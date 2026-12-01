import { createClient } from "@supabase/supabase-js";
import type { FeatureKey } from "../entitlements";

export class EntitlementCheckError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 503 | 500,
  ) {
    super(message);
    this.name = "EntitlementCheckError";
  }
}

export async function checkFeatureAccess(accessToken: string, feature: FeatureKey) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new EntitlementCheckError("Supabase is not configured.", 503);
  }

  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data: userData, error: userError } = await client.auth.getUser(accessToken);
  if (userError || !userData.user) {
    throw new EntitlementCheckError("A valid sign-in session is required.", 401);
  }

  const { data, error } = await client.rpc("has_feature_access", {
    p_feature_key: feature,
  });
  if (error) {
    throw new EntitlementCheckError(`Could not check feature access: ${error.message}`, 500);
  }

  return { userId: userData.user.id, allowed: data === true };
}
