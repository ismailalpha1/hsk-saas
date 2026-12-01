import test from "node:test";
import assert from "node:assert/strict";
import {
  canSendMarketingNurture,
  isMarketingOptIn,
  isMarketingLocale,
  normalizeLeadEmail,
} from "./email-marketing.ts";

test("lead email normalization trims and lowercases valid input", () => {
  assert.equal(normalizeLeadEmail("  Learner@Example.com "), "learner@example.com");
});

test("lead email validation rejects malformed and oversized input", () => {
  assert.equal(normalizeLeadEmail("not-an-email"), null);
  assert.equal(normalizeLeadEmail(`a@${"b".repeat(250)}.com`), null);
  assert.equal(normalizeLeadEmail(null), null);
});

test("marketing consent requires an explicit true value", () => {
  assert.equal(isMarketingOptIn(true), true);
  assert.equal(isMarketingOptIn(false), false);
  assert.equal(isMarketingOptIn(undefined), false);
});

test("marketing locale is restricted to supported translations", () => {
  assert.equal(isMarketingLocale("fr"), true);
  assert.equal(isMarketingLocale("de"), false);
});

test("nurture sends require consent and stop after registration", () => {
  assert.equal(canSendMarketingNurture("subscribed", null), true);
  assert.equal(canSendMarketingNurture("unsubscribed", null), false);
  assert.equal(canSendMarketingNurture("subscribed", "2026-12-01T10:00:00Z"), false);
});
