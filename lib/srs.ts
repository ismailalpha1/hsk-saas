export type Recall = "again" | "hard" | "good" | "easy";
export type Card = {
  ease: number;
  interval: number;
  next: number;
  reviews: number;
  correct: number;
  incorrect: number;
  firstReviewed: number;
  lastReviewed: number;
};

export function review(c: Card | undefined, rating: Recall | boolean): Card {
  const now = Date.now();
  const previous = c ?? {
    ease: 2.5, interval: 0, next: 0, reviews: 0, correct: 0, incorrect: 0,
    firstReviewed: now, lastReviewed: 0,
  };
  const choice: Recall = typeof rating === "boolean" ? rating ? "good" : "again" : rating;
  let ease = previous.ease;
  let interval = previous.interval;
  let next = now;
  let correct = previous.correct;
  let incorrect = previous.incorrect;

  if (choice === "again") {
    ease = Math.max(1.3, ease - 0.2);
    interval = 0;
    next += 10 * 60 * 1000;
    incorrect += 1;
  } else {
    correct += 1;
    if (choice === "hard") {
      ease = Math.max(1.3, ease - 0.15);
      interval = Math.max(1, Math.round((interval || 1) * 1.2));
    } else if (choice === "easy") {
      ease += 0.15;
      interval = interval === 0 ? 4 : Math.max(1, Math.round(interval * ease * 1.3));
    } else {
      ease += 0.05;
      interval = interval === 0 ? 1 : interval === 1 ? 3 : Math.max(1, Math.round(interval * ease));
    }
    next += interval * 24 * 60 * 60 * 1000;
  }

  return {
    ease, interval, next, reviews: previous.reviews + 1, correct, incorrect,
    firstReviewed: previous.firstReviewed || now, lastReviewed: now,
  };
}

export const isDue = (c?: Card) => !c || c.next <= Date.now();
export const isMastered = (c?: Card) => Boolean(c && c.reviews >= 5 && c.interval >= 21);
