"use client";
import { useEffect, useState } from "react";
import { Lang } from "./words";
import { Card, Recall, review } from "./srs";
import { supabase } from "./supabase";

const KEY = "hsk-state-v1";
export type QuizMode = "meaning" | "pinyin" | "listening" | "sentence";
export type QuizRecord = { id: string; mode: QuizMode; score: number; total: number; createdAt: number };
export type DailyProgress = {
  date: string;
  reviews: number;
  correct: number;
  quizzes: number;
  reviewXp: number;
  missionClaimed: boolean;
  reviewedIds: number[];
  quizRewardedModes: QuizMode[];
};
export type State = {
  lang: Lang;
  level: number;
  xp: number;
  streak: number;
  last: string;
  cards: Record<number, Card>;
  favorites: number[];
  notes: Record<number, string>;
  daily: DailyProgress;
  history: QuizRecord[];
};

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const previousDay = (day: string) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const emptyDaily = (date = today()): DailyProgress => ({
  date, reviews: 0, correct: 0, quizzes: 0, reviewXp: 0, missionClaimed: false,
  reviewedIds: [], quizRewardedModes: [],
});
const init: State = {
  lang: "en", level: 1, xp: 0, streak: 0, last: "", cards: {},
  favorites: [], notes: {}, daily: emptyDaily(), history: [],
};
const makeStorageKey = (userId?: string) => userId ? `${KEY}:${userId}` : KEY;

function readState(key: string): State {
  const raw = localStorage.getItem(key);
  if (!raw) return init;
  const value = JSON.parse(raw) as Partial<State>;
  const cards = Object.fromEntries(Object.entries(value.cards ?? {}).map(([id, c]) => {
    const old = c as Partial<Card>;
    const reviewedAt = old.lastReviewed ?? old.next ?? Date.now();
    return [Number(id), {
      ease: old.ease ?? 2.5,
      interval: old.interval ?? 0,
      next: old.next ?? 0,
      reviews: old.reviews ?? 0,
      correct: old.correct ?? 0,
      incorrect: old.incorrect ?? 0,
      firstReviewed: old.firstReviewed ?? reviewedAt,
      lastReviewed: old.lastReviewed ?? 0,
    }];
  }));
  const date = today();
  return {
    ...init,
    ...value,
    cards,
    favorites: Array.isArray(value.favorites) ? value.favorites : [],
    notes: value.notes ?? {},
    daily: value.daily?.date === date ? {
      ...emptyDaily(date),
      ...value.daily,
      reviewedIds: Array.isArray(value.daily.reviewedIds) ? value.daily.reviewedIds : [],
      quizRewardedModes: Array.isArray(value.daily.quizRewardedModes) ? value.daily.quizRewardedModes : [],
    } : emptyDaily(date),
    history: Array.isArray(value.history) ? value.history.slice(0, 30) : [],
  };
}

type ProgressRow = {
  word_id: number;
  ease: number;
  interval_days: number;
  next_review: string;
  reviews: number;
  correct: number;
  incorrect: number;
  first_reviewed_at: string | null;
  last_reviewed_at: string | null;
};
type VocabularyRow = { word_id: number; is_favorite: boolean; note: string };
type QuizRow = { id: number; mode: string; score: number; total: number; created_at: string };
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

export function useApp() {
  const [s, setS] = useState<State>(init);
  const [ready, setReady] = useState(false);
  const [storageKey, setStorageKey] = useState(KEY);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    let active = true;
    async function restore() {
      let userId: string | undefined;
      try {
        const { data, error } = await supabase?.auth.getSession() ?? { data: { session: null }, error: null };
        if (error) throw error;
        userId = data.session?.user.id;
      } catch (error) {
        if (active) setSyncError(`Could not check your sign-in session: ${errorText(error)}`);
      }

      const key = makeStorageKey(userId);
      let restored = init;
      try {
        restored = readState(key);
      } catch (error) {
        if (active) setSyncError(`Could not read saved progress: ${errorText(error)}`);
      }

      if (userId && supabase) {
        const { data, error } = await supabase.from("user_word_progress")
          .select("word_id,ease,interval_days,next_review,reviews,correct,incorrect,first_reviewed_at,last_reviewed_at");
        if (error) {
          if (active) setSyncError(`Could not load cloud progress: ${error.message}`);
        } else if (data?.length) {
          const remote = Object.fromEntries((data as ProgressRow[]).map(row => [row.word_id, {
            ease: row.ease,
            interval: row.interval_days,
            next: new Date(row.next_review).getTime(),
            reviews: row.reviews,
            correct: row.correct,
            incorrect: row.incorrect,
            firstReviewed: row.first_reviewed_at ? new Date(row.first_reviewed_at).getTime() : 0,
            lastReviewed: row.last_reviewed_at ? new Date(row.last_reviewed_at).getTime() : 0,
          }]));
          restored = { ...restored, cards: { ...restored.cards, ...remote } };
        }

        const { data: vocabularyRows, error: vocabularyError } = await supabase.from("user_vocabulary")
          .select("word_id,is_favorite,note");
        if (vocabularyError) {
          if (active) setSyncError(`Could not load saved vocabulary: ${vocabularyError.message}`);
        } else if (vocabularyRows?.length) {
          const remote = vocabularyRows as VocabularyRow[];
          const remoteFavorites = remote.filter(row => row.is_favorite).map(row => row.word_id);
          const notes = Object.fromEntries(remote.filter(row => row.note).map(row => [row.word_id, row.note]));
          restored = {
            ...restored,
            favorites: [...new Set([...restored.favorites, ...remoteFavorites])],
            notes: { ...restored.notes, ...notes },
          };
        }

        const { data: quizRows, error: quizError } = await supabase.from("quiz_sessions")
          .select("id,mode,score,total,created_at").order("created_at", { ascending: false }).limit(30);
        if (quizError) {
          if (active) setSyncError(`Could not load quiz history: ${quizError.message}`);
        } else if (quizRows?.length) {
          const validModes = ["meaning", "pinyin", "listening", "sentence"] as const;
          const remoteHistory = (quizRows as QuizRow[]).flatMap(row => {
            if (!validModes.includes(row.mode as typeof validModes[number])) return [];
            return [{
              id: `cloud-${row.id}`,
              mode: row.mode as typeof validModes[number],
              score: row.score,
              total: row.total,
              createdAt: new Date(row.created_at).getTime(),
            }];
          });
          restored = {
            ...restored,
            history: [...remoteHistory, ...restored.history].sort((a, b) => b.createdAt - a.createdAt).slice(0, 30),
          };
        }
      }

      if (active) {
        setStorageKey(key);
        setS(restored);
        setReady(true);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(s));
    } catch (error) {
      setSyncError(`Could not save local progress: ${errorText(error)}`);
    }
    document.documentElement.lang = s.lang;
    document.documentElement.dir = s.lang === "ar" ? "rtl" : "ltr";
  }, [s, ready, storageKey]);

  const set = (patch: Partial<State>) => setS(previous => ({ ...previous, ...patch }));
  const answer = (id: number, rating: Recall | boolean) => {
    const date = today();
    const correct = rating === true || rating === "hard" || rating === "good" || rating === "easy";
    const updatedCard = review(s.cards[id], rating);
    setS(previous => {
      const daily = previous.daily.date === date ? previous.daily : emptyDaily(date);
      const card = review(previous.cards[id], rating);
      const firstCorrectToday = correct && !daily.reviewedIds.includes(id);
      const requestedReviewXp = firstCorrectToday ? previous.cards[id] ? 3 : 5 : 0;
      const reviewXp = Math.min(requestedReviewXp, Math.max(0, 60 - daily.reviewXp));
      const reviews = daily.reviews + 1;
      const missionReward = !daily.missionClaimed && reviews >= 10;
      const streak = previous.last === date ? previous.streak : previous.last === previousDay(date) ? previous.streak + 1 : 1;
      return {
        ...previous,
        streak,
        last: date,
        xp: previous.xp + reviewXp + (missionReward ? 25 : 0),
        daily: {
          ...daily,
          reviews,
          correct: daily.correct + (correct ? 1 : 0),
          reviewXp: daily.reviewXp + reviewXp,
          missionClaimed: daily.missionClaimed || missionReward,
          reviewedIds: firstCorrectToday ? [...daily.reviewedIds, id] : daily.reviewedIds,
        },
        cards: { ...previous.cards, [id]: card },
      };
    });

    void (async () => {
      if (!supabase) return;
      const { data, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      const userId = data.session?.user.id;
      if (!userId) return;
      const { error } = await supabase.from("user_word_progress").upsert({
        user_id: userId,
        word_id: id,
        ease: updatedCard.ease,
        interval_days: updatedCard.interval,
        next_review: new Date(updatedCard.next).toISOString(),
        reviews: updatedCard.reviews,
        correct: updatedCard.correct,
        incorrect: updatedCard.incorrect,
        first_reviewed_at: new Date(updatedCard.firstReviewed).toISOString(),
        last_reviewed_at: new Date(updatedCard.lastReviewed).toISOString(),
      });
      if (error) throw error;
    })().catch(error => setSyncError(`Could not sync review: ${errorText(error)}`));
  };

  const syncVocabulary = async (id: number, favorite: boolean, note: string) => {
    if (!supabase) return;
    const { data, error: authError } = await supabase.auth.getSession();
    if (authError) throw authError;
    const userId = data.session?.user.id;
    if (!userId) return;
    const { error } = await supabase.from("user_vocabulary").upsert({
      user_id: userId, word_id: id, is_favorite: favorite, note, updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  };
  const toggleFavorite = (id: number) => {
    const favorite = !s.favorites.includes(id);
    setS(previous => ({
      ...previous,
      favorites: favorite ? [...previous.favorites, id] : previous.favorites.filter(item => item !== id),
    }));
    void syncVocabulary(id, favorite, s.notes[id] ?? "")
      .catch(error => setSyncError(`Could not sync favorite: ${errorText(error)}`));
  };
  const saveNote = (id: number, note: string) => {
    setS(previous => ({ ...previous, notes: { ...previous.notes, [id]: note } }));
    void syncVocabulary(id, s.favorites.includes(id), note)
      .catch(error => setSyncError(`Could not sync note: ${errorText(error)}`));
  };
  const recordQuiz = (mode: QuizMode, score: number, total: number) => {
    const record: QuizRecord = { id: crypto.randomUUID(), mode, score, total, createdAt: Date.now() };
    setS(previous => {
      const date = today();
      const daily = previous.daily.date === date ? previous.daily : emptyDaily(date);
      const qualifies = total > 0 && score / total >= 0.6;
      const rewardQuiz = qualifies && !daily.quizRewardedModes.includes(mode);
      return {
        ...previous,
        xp: previous.xp + (rewardQuiz ? 20 : 0),
        daily: {
          ...daily,
          quizzes: daily.quizzes + 1,
          quizRewardedModes: rewardQuiz ? [...daily.quizRewardedModes, mode] : daily.quizRewardedModes,
        },
        history: [record, ...previous.history].slice(0, 30),
      };
    });
    void (async () => {
      if (!supabase) return;
      const { data, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      const userId = data.session?.user.id;
      if (!userId) return;
      const { error } = await supabase.from("quiz_sessions").insert({
        user_id: userId, mode, level: s.level, score, total,
      });
      if (error) throw error;
    })().catch(error => setSyncError(`Could not sync quiz result: ${errorText(error)}`));
  };

  return { s, ready, set, answer, toggleFavorite, saveNote, recordQuiz, syncError };
}
