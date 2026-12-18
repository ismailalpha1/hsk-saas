import assert from "node:assert/strict";
import { test } from "node:test";
import { canAutoStartQuiz, distinctQuizOptions, pinyinDistractors, sentenceTokens } from "./quiz.ts";
import type { Word } from "./words.ts";

const word = (id: number, hanzi: string, en: string, ar: string, fr: string): Word => ({
  id, hanzi, pinyin: "", level: 1, tr: { en, ar, fr },
});

test("meaning choices stay distinct when switching languages", () => {
  const target = word(1, "公共汽车", "bus", "حافلة", "bus");
  const candidates = [
    target,
    word(2, "公交车", "bus", "حافلة", "bus"),
    word(3, "甲", "first", "أول", "bus"),
    word(4, "乙", "second", "ثان", "deux"),
    word(5, "丙", "third", "", "trois"),
    word(6, "丁", "third", "ثالث", "trois"),
  ];
  assert.deepEqual(distinctQuizOptions(target, candidates, "meaning").map(item => item.id), [1, 4, 6]);
});

test("listening choices do not repeat the displayed Chinese characters", () => {
  const target = word(1, "行", "go", "اذهب", "aller");
  const candidates = [
    word(2, "行", "row", "صف", "rang"),
    word(3, "走", "walk", "يمشي", "marcher"),
  ];
  assert.deepEqual(distinctQuizOptions(target, candidates, "listening").map(item => item.id), [1, 3]);
});

test("lesson quiz auto-start waits until saved learning progress is restored", () => {
  assert.equal(canAutoStartQuiz({
    storeReady: false,
    routeReady: true,
    wordsLoaded: true,
    hasRequest: true,
  }), false);
  assert.equal(canAutoStartQuiz({
    storeReady: true,
    routeReady: true,
    wordsLoaded: true,
    hasRequest: true,
  }), true);
});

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
