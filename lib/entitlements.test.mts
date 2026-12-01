import test from "node:test";
import assert from "node:assert/strict";
import { isFeatureKey } from "./entitlements.ts";

test("feature access accepts only registered entitlement keys", () => {
  assert.equal(isFeatureKey("hsk_1_3"), true);
  assert.equal(isFeatureKey("advanced_conversations"), true);
  assert.equal(isFeatureKey("unknown_feature"), false);
  assert.equal(isFeatureKey(null), false);
});
