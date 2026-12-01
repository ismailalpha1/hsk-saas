import assert from "node:assert/strict";
import { test } from "node:test";
import { isDue, isMastered, review } from "./srs.ts";

test("a new correct review starts a one-day interval and records learning stats", () => {
  const before = Date.now();
  const card = review(undefined, "good");

  assert.equal(card.interval, 1);
  assert.equal(card.reviews, 1);
  assert.equal(card.correct, 1);
  assert.equal(card.incorrect, 0);
  assert.ok(card.next >= before + 24 * 60 * 60 * 1000);
});

test("again lowers ease and schedules a short relearning interval", () => {
  const before = Date.now();
  const card = review(undefined, "again");

  assert.equal(card.interval, 0);
  assert.equal(card.ease, 2.3);
  assert.equal(card.incorrect, 1);
  assert.ok(card.next >= before + 10 * 60 * 1000);
  assert.ok(card.next <= before + 10 * 60 * 1000 + 100);
});

test("again resets a long interval, preserves correct counts, and respects the ease floor", () => {
  const previous = {
    ease: 1.35, interval: 12, next: 0, reviews: 7, correct: 5, incorrect: 2,
    firstReviewed: 1, lastReviewed: 2,
  };
  const original = { ...previous };
  const card = review(previous, "again");

  assert.equal(card.ease, 1.3);
  assert.equal(card.interval, 0);
  assert.equal(card.reviews, 8);
  assert.equal(card.correct, 5);
  assert.equal(card.incorrect, 3);
  assert.deepEqual(previous, original);
});

test("hard, good, and easy ratings produce progressively longer scheduling", () => {
  const card = { ease: 2.5, interval: 3, next: 0, reviews: 2, correct: 2, incorrect: 0, firstReviewed: 1, lastReviewed: 2 };
  const hard = review(card, "hard");
  const good = review(card, "good");
  const easy = review(card, "easy");

  assert.ok(hard.interval < good.interval);
  assert.ok(good.interval < easy.interval);
  assert.equal(easy.correct, 3);
});

test("mastery requires both repeated reviews and a long interval", () => {
  const card = { ease: 2.5, interval: 30, next: 0, reviews: 4, correct: 4, incorrect: 0, firstReviewed: 1, lastReviewed: 2 };

  assert.equal(isMastered(card), false);
  assert.equal(isMastered(review(card, "good")), true);
  assert.equal(isDue(card), true);
});

test("a word is not due before its scheduled review time", () => {
  const card = { ease: 2.5, interval: 1, next: Date.now() + 60_000, reviews: 1, correct: 1, incorrect: 0, firstReviewed: 1, lastReviewed: 2 };
  assert.equal(isDue(card), false);
});
