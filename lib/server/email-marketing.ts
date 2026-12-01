import "server-only";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export type EmailJobKind =
  | "starter_pack"
  | "nurture"
  | "unsubscribe"
  | "exit_nurture"
  | "sync_marketing_contact";

export type MarketingMessage = {
  to: string;
  locale: "en" | "fr" | "ar";
  templateKey: string;
  variables: Record<string, string>;
  unsubscribeUrl?: string;
  idempotencyKey: string;
};

export type ProviderWebhookEvent = {
  eventId: string;
  type: "delivered" | "clicked" | "bounced" | "unsubscribed";
  messageId?: string;
  recipientEmail?: string;
  occurredAt: string;
};

export interface EmailMarketingProvider {
  readonly id: string;
  sendTransactional(message: MarketingMessage): Promise<{ messageId: string }>;
  sendMarketing(message: MarketingMessage): Promise<{ messageId: string }>;
  syncMarketingContact(input: {
    email: string;
    locale: "en" | "fr" | "ar";
    tags: string[];
    unsubscribeUrl: string;
    idempotencyKey: string;
  }): Promise<void>;
  unsubscribeMarketingContact(email: string, idempotencyKey: string): Promise<void>;
  exitNurtureSequence(email: string, idempotencyKey: string): Promise<void>;
  verifyWebhook(rawBody: string, headers: Headers): Promise<boolean>;
  parseWebhook(rawBody: string, headers: Headers): Promise<ProviderWebhookEvent[]>;
}

const providerAdapters = new Map<string, EmailMarketingProvider>();

export function registerEmailMarketingProvider(provider: EmailMarketingProvider) {
  if (providerAdapters.has(provider.id)) {
    throw new EmailMarketingConfigError(`An email adapter named "${provider.id}" is already registered.`);
  }
  providerAdapters.set(provider.id, provider);
}

export class EmailMarketingConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailMarketingConfigError";
  }
}

export function createEmailMarketingAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new EmailMarketingConfigError("Server-side Supabase service credentials are not configured.");
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function resolveEmailMarketingProvider(): Promise<EmailMarketingProvider | null> {
  const providerId = process.env.XUEVIA_EMAIL_PROVIDER?.trim();
  if (!providerId) return null;
  const { loadConfiguredEmailMarketingProviders } = await import("./email-marketing-provider-registry");
  await loadConfiguredEmailMarketingProviders();
  const provider = providerAdapters.get(providerId);
  if (!provider) {
    throw new EmailMarketingConfigError(
      `The configured email provider "${providerId}" has no server adapter.`,
    );
  }
  return provider;
}

export function getUnsubscribeToken(leadId: string) {
  const secret = process.env.XUEVIA_UNSUBSCRIBE_SECRET;
  if (!secret) {
    throw new EmailMarketingConfigError("The unsubscribe signing secret is not configured.");
  }
  return createHmac("sha256", secret)
    .update(`xuevia-marketing-unsubscribe:${leadId}`)
    .digest("base64url");
}

export function getUnsubscribeUrl(leadId: string) {
  const configuredUrl = process.env.XUEVIA_APP_URL?.trim();
  if (!configuredUrl) throw new EmailMarketingConfigError("The app URL is not configured.");
  let appUrl: URL;
  try {
    appUrl = new URL(configuredUrl);
  } catch {
    throw new EmailMarketingConfigError("The app URL must be a valid absolute URL.");
  }
  const isLocalHttp = appUrl.protocol === "http:"
    && (appUrl.hostname === "localhost" || appUrl.hostname === "127.0.0.1");
  if (appUrl.protocol !== "https:" && !isLocalHttp) {
    throw new EmailMarketingConfigError("The app URL must use HTTPS outside local development.");
  }
  if (appUrl.username || appUrl.password || appUrl.search || appUrl.hash || appUrl.pathname !== "/") {
    throw new EmailMarketingConfigError("The app URL must be a plain origin without credentials or a path.");
  }
  const token = getUnsubscribeToken(leadId);
  return new URL(`/unsubscribe?token=${encodeURIComponent(token)}`, appUrl.origin).toString();
}

export function getStarterPackUrl() {
  const configuredUrl = process.env.XUEVIA_STARTER_PACK_URL?.trim();
  if (!configuredUrl) throw new EmailMarketingConfigError("Starter Pack URL is not configured.");
  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new EmailMarketingConfigError("Starter Pack URL must be a valid absolute URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new EmailMarketingConfigError("Starter Pack URL must be an HTTPS URL without embedded credentials.");
  }
  return url.toString();
}

export function hashUnsubscribeToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function getLeadRateLimitBucketKey(ip: string) {
  const secret = process.env.XUEVIA_MARKETING_RATE_LIMIT_SECRET;
  if (!secret) {
    throw new EmailMarketingConfigError("The marketing rate-limit secret is not configured.");
  }
  return createHmac("sha256", secret).update(`xuevia-lead-capture:${ip}`).digest("hex");
}

export function isAuthorizedCronRequest(request: Request) {
  const expected = process.env.XUEVIA_MARKETING_CRON_SECRET;
  const match = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!expected || !match || match[1].length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(match[1]), Buffer.from(expected));
}
