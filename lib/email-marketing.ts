export type MarketingLocale = "en" | "fr" | "ar";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function normalizeLeadEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

export function isMarketingOptIn(value: unknown): value is true {
  return value === true;
}

export function isMarketingLocale(value: unknown): value is MarketingLocale {
  return value === "en" || value === "fr" || value === "ar";
}

export function canSendMarketingNurture(
  subscriptionStatus: string | null,
  registeredAt: string | null,
): boolean {
  return subscriptionStatus === "subscribed" && registeredAt === null;
}
