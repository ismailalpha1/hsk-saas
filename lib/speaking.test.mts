import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { assessSpeakingAttempt, buildSpeakingExercises } from "./speaking.ts";
import type { SpeakingDialogue } from "./speaking.ts";

const dialogues = JSON.parse(
  await readFile(new URL("../data/practical-dialogues.json", import.meta.url), "utf8"),
) as SpeakingDialogue[];

test("guided speaking exercises use existing localized dialogue lines", () => {
  const exercises = buildSpeakingExercises(dialogues);

  assert.equal(exercises.length, 11);
  assert.equal(new Set(exercises.map(exercise => exercise.title.en)).size, exercises.length);
  assert.ok(exercises.every(exercise =>
    exercise.hanzi && exercise.pinyin
    && exercise.vocabulary.every(word => exercise.hanzi.includes(word))
    && ["en", "fr", "ar"].every(locale =>
      exercise.title[locale] && exercise.situation[locale] && exercise.translations[locale])));
  assert.deepEqual(exercises.map(exercise => exercise.level), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3]);
});

test("speaking transcript match ignores punctuation and whitespace", () => {
  assert.deepEqual(
    assessSpeakingAttempt("我要苹果和牛奶。", " 我要苹果 和牛奶！ ", ["苹果", "牛奶"]),
    { matches: true, missingVocabulary: [] },
  );
});

test("speaking feedback reports missing vocabulary without treating it as a pass", () => {
  assert.deepEqual(
    assessSpeakingAttempt("我要苹果和牛奶。", "我要苹果。", ["苹果", "牛奶"]),
    { matches: false, missingVocabulary: ["牛奶"] },
  );
});

test("speaking transcript detects differing sentence order when vocabulary is present", () => {
  assert.deepEqual(
    assessSpeakingAttempt("我喜欢学习中文。", "我学习喜欢中文", ["我", "喜欢", "中文"]),
    { matches: false, missingVocabulary: [] },
  );
});
