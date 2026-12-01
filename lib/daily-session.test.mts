import assert from "node:assert/strict";
import { test } from "node:test";
import { getDailyTargets } from "./daily-session.ts";

test("daily review and new-word goals remain stable after completing cards", () => {
  const first = getDailyTargets(15, [3], [4], [1, 2], [5, 6]);
  const afterCompleting = getDailyTargets(15, [], [], [1, 2, 3], [4, 5, 6]);

  assert.deepEqual(first, { reviewDone: 2, reviewTarget: 3, newDone: 2, newTarget: 3 });
  assert.deepEqual(afterCompleting, { reviewDone: 3, reviewTarget: 3, newDone: 3, newTarget: 3 });
});

test("session targets are capped by the selected duration", () => {
  const targets = getDailyTargets(5, [1, 2, 3, 4, 5, 6], [7, 8, 9], [1, 2, 3, 4, 5, 6], [7, 8, 9]);

  assert.deepEqual(targets, { reviewDone: 5, reviewTarget: 5, newDone: 2, newTarget: 2 });
});
