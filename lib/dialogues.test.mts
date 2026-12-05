import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

type Translation = { en: string; fr: string; ar: string };
type Dialogue = {
  id: string;
  level: number;
  title: Translation;
  situation: Translation;
  context: Translation;
  speakers: Record<string, { zh: string; en: string; fr: string; ar: string }>;
  lines: { speaker: string; zh: string; pinyin: string; translations: Translation }[];
  keyVocabulary: { hanzi: string; pinyin: string; translations: Translation }[];
  comprehension: {
    question: Translation;
    choices: { translations: Translation; correct: boolean }[];
  };
  sentenceBuilder: {
    instruction: Translation;
    tokens: string[];
    answerZh: string;
    pinyin: string;
    translations: Translation;
  };
};

const dialogues = JSON.parse(
  await readFile(new URL("../data/practical-dialogues.json", import.meta.url), "utf8"),
) as Dialogue[];
const words = JSON.parse(
  await readFile(new URL("../data/words.json", import.meta.url), "utf8"),
) as [string, string, number, string, string, string][];

test("practical dialogues provide localized conversation, comprehension, and sentence practice", () => {
  assert.equal(dialogues.length, 15);
  assert.equal(new Set(dialogues.map(dialogue => dialogue.id)).size, dialogues.length);
  for (const level of [1, 2, 3]) {
    assert.equal(dialogues.filter(dialogue => dialogue.level === level).length, 5);
  }

  for (const dialogue of dialogues) {
    for (const localized of [dialogue.title, dialogue.situation, dialogue.context]) {
      assert.ok(["en", "fr", "ar"].every(lang => localized[lang]));
    }
    assert.ok(Object.values(dialogue.speakers).every(speaker =>
      speaker.zh && speaker.en && speaker.fr && speaker.ar));
    assert.ok(dialogue.lines.length >= 4, `${dialogue.id} needs a short conversation`);
    assert.ok(dialogue.lines.every(line => line.speaker && line.zh && line.pinyin));
    assert.ok(dialogue.lines.every(line => ["en", "fr", "ar"].every(lang => line.translations[lang])));
    assert.equal(dialogue.comprehension.choices.filter(choice => choice.correct).length, 1);
    assert.ok(dialogue.comprehension.choices.every(choice => ["en", "fr", "ar"].every(lang => choice.translations[lang])));
    assert.equal(dialogue.sentenceBuilder.tokens.join(""), dialogue.sentenceBuilder.answerZh);
    assert.ok(dialogue.sentenceBuilder.pinyin);
    assert.ok(["en", "fr", "ar"].every(lang => dialogue.sentenceBuilder.translations[lang]));
  }
});

test("dialogue key vocabulary references words already in the HSK dataset", () => {
  const sourceWords = new Set(words.map(([hanzi, pinyin]) => `${hanzi}\u0000${pinyin.toLowerCase()}`));
  const unlisted = dialogues.flatMap(dialogue =>
    dialogue.keyVocabulary
      .filter(word => !sourceWords.has(`${word.hanzi}\u0000${word.pinyin.toLowerCase()}`))
      .map(word => `${dialogue.id}: ${word.hanzi} (${word.pinyin})`),
  );

  assert.deepEqual(unlisted, []);
});
