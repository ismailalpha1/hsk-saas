import assert from "node:assert/strict";
import { test } from "node:test";
import { pinyinDistractors, sentenceTokens } from "./quiz.ts";

test("pinyin distractors preserve the syllables but change tone marks", () => {
  const choices = pinyinDistractors("xuéxiào", ["xuéxiào", "yīyuàn", "gōngzuò", "xuéxí"]);

  assert.equal(choices.length, 3);
  assert.ok(choices.includes("xuěxiào"));
  assert.ok(choices.includes("xuéxiǎo"));
  assert.ok(!choices.includes("xuéxiào"));
});

test("sentence tokenization uses known words and keeps terminal punctuation separate", () => {
  const result = sentenceTokens("我今天去学校。", ["我", "今天", "去", "学校"]);

  assert.deepEqual(result, { tokens: ["我", "今天", "去", "学校"], punctuation: "。" });
});
