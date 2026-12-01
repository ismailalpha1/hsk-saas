export const FEATURE_KEYS = [
  "hsk_1_3",
  "core_vocabulary",
  "essential_exercises",
  "progress_tracking",
  "hsk_4_5",
  "advanced_conversations",
  "premium_learning_tools",
] as const;

export type FeatureKey = typeof FEATURE_KEYS[number];

const FEATURE_KEY_SET: ReadonlySet<string> = new Set(FEATURE_KEYS);

export function isFeatureKey(value: string | null): value is FeatureKey {
  return value !== null && FEATURE_KEY_SET.has(value);
}
