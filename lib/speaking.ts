export type SpeakingLocaleText = Record<"en" | "fr" | "ar", string>;

export type SpeakingDialogue = {
  id: string;
  level: number;
  title: SpeakingLocaleText;
  situation: SpeakingLocaleText;
  lines: {
    zh: string;
    pinyin: string;
    translations: SpeakingLocaleText;
  }[];
  keyVocabulary: {
    hanzi: string;
    pinyin: string;
    translations: SpeakingLocaleText;
  }[];
};

export type SpeakingExercise = {
  id: string;
  level: number;
  title: SpeakingLocaleText;
  situation: SpeakingLocaleText;
  hanzi: string;
  pinyin: string;
  translations: SpeakingLocaleText;
  vocabulary: string[];
};

const exerciseSources = [
  { dialogueId: "buying-groceries", lineIndex: 1 },
  { dialogueId: "ordering-food-and-drinks", lineIndex: 3 },
  { dialogueId: "introducing-yourself", lineIndex: 1 },
  { dialogueId: "daily-routine", lineIndex: 1 },
  { dialogueId: "football-and-hobbies", lineIndex: 1 },
  { dialogueId: "at-the-pharmacy", lineIndex: 2 },
  { dialogueId: "buying-a-train-ticket", lineIndex: 2 },
  { dialogueId: "finding-a-lost-phone", lineIndex: 0 },
  { dialogueId: "meeting-a-friend", lineIndex: 2 },
  { dialogueId: "asking-directions", lineIndex: 0 },
  { dialogueId: "planning-a-weekend-trip", lineIndex: 1 },
] as const;

export function buildSpeakingExercises(dialogues: readonly SpeakingDialogue[]): SpeakingExercise[] {
  return exerciseSources.map(({ dialogueId, lineIndex }) => {
    const dialogue = dialogues.find(item => item.id === dialogueId);
    const line = dialogue?.lines[lineIndex];
    if (!dialogue || !line) {
      throw new Error(`Speaking exercise source "${dialogueId}" line ${lineIndex} is missing.`);
    }

    return {
      id: `${dialogueId}-${lineIndex}`,
      level: dialogue.level,
      title: dialogue.title,
      situation: dialogue.situation,
      hanzi: line.zh,
      pinyin: line.pinyin,
      translations: line.translations,
      vocabulary: dialogue.keyVocabulary
        .filter(word => line.zh.includes(word.hanzi))
        .map(word => word.hanzi),
    };
  });
}

function normalizeChineseText(value: string) {
  return value.normalize("NFC").replace(/[\s\p{P}\p{S}]/gu, "");
}

export type SpeakingAssessment = {
  matches: boolean;
  missingVocabulary: string[];
};

export function assessSpeakingAttempt(
  expected: string,
  transcript: string,
  vocabulary: readonly string[],
): SpeakingAssessment {
  const normalizedTranscript = normalizeChineseText(transcript);
  return {
    matches: normalizedTranscript.length > 0
      && normalizedTranscript === normalizeChineseText(expected),
    missingVocabulary: vocabulary.filter(word =>
      !normalizedTranscript.includes(normalizeChineseText(word))),
  };
}
