import raw from "@/data/words.json";
import { supabase } from "./supabase";

export type Lang = "en" | "ar" | "fr";
export type Word = {
  id: number;
  hanzi: string;
  pinyin: string;
  level: number;
  audioUrl?: string | null;
  tr: Record<Lang, string>;
  exampleZh?: string;
  examples?: Partial<Record<Lang, string>>;
};
type TranslationRow = {
  lang: string;
  meaning: string;
  example_zh: string | null;
  example_translated: string | null;
};
type SupabaseWord = {
  id: number;
  hanzi: string;
  pinyin: string;
  level: number;
  audio_url: string | null;
  word_translations: TranslationRow[];
};

const LOCAL: Word[] = (raw as [string, string, number, string, string, string][]).map((r, i) => ({
  id: i + 1,
  hanzi: r[0],
  pinyin: r[1],
  level: r[2],
  tr: { en: r[3], ar: r[4], fr: r[5] },
}));

export async function loadWords(level: number): Promise<Word[]> {
  if (!supabase) return LOCAL.filter(word => word.level === level);
  const { data, error } = await supabase.from("words")
    .select("id,hanzi,pinyin,level,audio_url,word_translations(lang,meaning,example_zh,example_translated)")
    .eq("level", level)
    .order("id")
    .limit(1500);
  if (error) throw new Error(`Could not load HSK ${level} vocabulary: ${error.message}`);
  return ((data ?? []) as SupabaseWord[]).map(word => {
    const translations: Record<Lang, string> = { en: "", ar: "", fr: "" };
    const examples: Partial<Record<Lang, string>> = {};
    let exampleZh: string | undefined;
    for (const translation of word.word_translations ?? []) {
      if (translation.lang === "en" || translation.lang === "ar" || translation.lang === "fr") {
        translations[translation.lang] = translation.meaning;
        if (translation.example_translated) examples[translation.lang] = translation.example_translated;
      }
      if (translation.example_zh) exampleZh = translation.example_zh;
    }
    return { ...word, audioUrl: word.audio_url, tr: translations, exampleZh, examples };
  });
}

export const speak = (text: string, audioUrl?: string | null) => {
  if (typeof window === "undefined") return;
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    void audio.play().catch(error => console.error("Could not play vocabulary audio.", error));
    return;
  }
  if (!window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = 0.8;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};
