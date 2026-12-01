export const SESSION_DURATIONS = [5, 15, 30] as const;
export type SessionDuration = typeof SESSION_DURATIONS[number];

export const SESSION_PLANS: Record<SessionDuration, {
  review: number;
  fresh: number;
  listening: number;
  challenge: number;
  times: [number, number, number, number];
}> = {
  5: { review: 5, fresh: 2, listening: 1, challenge: 1, times: [2, 1, 1, 1] },
  15: { review: 12, fresh: 5, listening: 3, challenge: 3, times: [5, 4, 3, 3] },
  30: { review: 20, fresh: 10, listening: 5, challenge: 5, times: [10, 8, 6, 6] },
};

export function getDailyTargets(
  duration: SessionDuration,
  dueWordIds: number[],
  freshWordIds: number[],
  reviewedWordIds: number[],
  learnedNewWordIds: number[],
) {
  const plan = SESSION_PLANS[duration];
  const reviewDone = Math.min(reviewedWordIds.length, plan.review);
  const newDone = Math.min(learnedNewWordIds.length, plan.fresh);
  const reviewTarget = Math.min(plan.review, new Set([...dueWordIds, ...reviewedWordIds]).size);
  const newTarget = Math.min(plan.fresh, new Set([...freshWordIds, ...learnedNewWordIds]).size);
  return { reviewDone, reviewTarget, newDone, newTarget };
}
