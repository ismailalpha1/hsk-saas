import type { Word } from "./words";

const TONE_GROUPS = ["āáǎà", "ēéěè", "īíǐì", "ōóǒò", "ūúǔù", "ǖǘǚǜ"];

export function distinctQuizOptions(word: Word, candidates: Word[], mode: "meaning" | "listening"): Word[] {
  const options = [word];
  for (const candidate of candidates) {
    if (options.length === 4) break;
    if (options.some(option => option.id === candidate.id)) continue;
    if (mode === "listening") {
      if (options.some(option => option.hanzi === candidate.hanzi)) continue;
    } else {
      const languages = ["en", "ar", "fr"] as const;
      if (languages.some(lang => !candidate.tr[lang].trim()
        || options.some(option => option.tr[lang].trim() === candidate.tr[lang].trim()))) continue;
    }
    options.push(candidate);
  }
  return options;
}

export function canAutoStartQuiz(state: {
  storeReady: boolean;
  routeReady: boolean;
  wordsLoaded: boolean;
  hasRequest: boolean;
}): boolean {
  return state.storeReady && state.routeReady && state.wordsLoaded && state.hasRequest;
}

export function pinyinDistractors(target: string, alternatives: string[]): string[] {
  const chars = Array.from(target);
  const tonePositions = chars.flatMap((char, index) => {
    const group = TONE_GROUPS.find(item => item.includes(char.toLowerCase()));
    return group ? [{ index, group, tone: group.indexOf(char.toLowerCase()) }] : [];
  });
  const results: string[] = [];

  const offsets = [1, 3, 2];
  for (let round = 0; round < offsets.length; round++) {
    for (const [positionIndex, position] of tonePositions.entries()) {
      const offset = offsets[(round + positionIndex) % offsets.length];
      const variant = [...chars];
      variant[position.index] = position.group[(position.tone + offset) % 4];
      const value = variant.join("");
      if (value !== target && !results.includes(value)) results.push(value);
    }
  }
  for (const value of alternatives) {
    if (value && value !== target && !results.includes(value)) results.push(value);
  }
  return results.slice(0, 3);
}

export function sentenceTokens(sentence: string, vocabulary: string[]) {
  const punctuation = sentence.match(/[。！？.!?]+$/u)?.[0] ?? "";
  const body = sentence.slice(0, sentence.length - punctuation.length).replace(/\s+/g, "");
  const words = [...new Set(vocabulary)].sort((a, b) => b.length - a.length);
  const tokens: string[] = [];
  let rest = body;

  while (rest.length) {
    const match = words.find(word => rest.startsWith(word));
    if (match) {
      tokens.push(match);
      rest = rest.slice(match.length);
    } else {
      const character = Array.from(rest)[0];
      tokens.push(character);
      rest = rest.slice(character.length);
    }
  }
  return { tokens, punctuation };
}
