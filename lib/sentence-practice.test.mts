import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sentenceTokens } from "./quiz.ts";

type SentencePrompt = {
  level: number;
  anchor: string;
  sentence: string;
  pinyin: string;
  translations: { en: string; fr: string; ar: string };
};

const prompts = JSON.parse(
  await readFile(new URL("../data/sentence-practice.json", import.meta.url), "utf8"),
) as SentencePrompt[];
const words = JSON.parse(
  await readFile(new URL("../data/words.json", import.meta.url), "utf8"),
) as [string, string, number, string, string, string][];

test("sentence practice includes six localized, vocabulary-anchored prompts for each available level", () => {
  const knownWords = new Set(words.map(([hanzi, , level]) => `${level}:${hanzi}`));

  for (const level of [1, 2, 3, 4]) {
    const levelPrompts = prompts.filter(prompt => prompt.level === level);
    assert.equal(levelPrompts.length, 6);
    assert.equal(new Set(levelPrompts.map(prompt => prompt.sentence)).size, 6);
    assert.ok(levelPrompts.every(prompt => knownWords.has(`${level}:${prompt.anchor}`)));
    assert.ok(levelPrompts.every(prompt => prompt.pinyin
      && ["en", "fr", "ar"].every(language => prompt.translations[language])));
    for (const prompt of levelPrompts) {
      const vocabulary = words.filter(word => word[2] === level).map(word => word[0]);
      const tokenized = sentenceTokens(prompt.sentence, vocabulary);
      assert.equal(tokenized.tokens.join("") + tokenized.punctuation, prompt.sentence);
    }
  }
});
