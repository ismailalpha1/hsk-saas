"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lang } from "./words";
import { Card, Recall, review } from "./srs";
import { LessonCompletion } from "./course";
import { errorText } from "./error-message";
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
export type DailyActivity = {
  reviews: number;
  correct: number;
  newWords: number;
  reviewedWordIds: number[];
  newWordIds: number[];
  quizzes: number;
  quizQuestions: number;
  quizCorrect: number;
  studySeconds: number;
  listeningCompleted: boolean;
  dailyChallengeCompleted: boolean;
};
type PendingReview = {
  eventId: string;
  userId: string;
  wordId: number;
  rating: Recall;
  activityKind: "review" | "new" | "quiz";
  correct: boolean;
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
  activity: Record<string, DailyActivity>;
  history: QuizRecord[];
  onboardingComplete: boolean;
  learningSettingsUpdatedAt: number;
  lessonProgress: Record<string, LessonCompletion>;
  pendingReviews: PendingReview[];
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
const emptyActivity = (): DailyActivity => ({
  reviews: 0, correct: 0, newWords: 0, reviewedWordIds: [], newWordIds: [],
  quizzes: 0, quizQuestions: 0, quizCorrect: 0, studySeconds: 0,
  listeningCompleted: false, dailyChallengeCompleted: false,
});
const init: State = {
  lang: "en", level: 1, xp: 0, streak: 0, last: "", cards: {},
  favorites: [], notes: {}, daily: emptyDaily(), activity: {}, history: [],
  onboardingComplete: false, learningSettingsUpdatedAt: 0, lessonProgress: {}, pendingReviews: [],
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
  const activity = value.activity && typeof value.activity === "object" && !Array.isArray(value.activity)
    ? Object.fromEntries(Object.entries(value.activity).map(([day, raw]) => {
      const entry = raw && typeof raw === "object" ? raw as Partial<DailyActivity> : {};
      const count = (input: unknown) => typeof input === "number" && Number.isFinite(input) ? input : 0;
      return [day, {
        ...emptyActivity(),
        reviews: count(entry.reviews),
        correct: count(entry.correct),
        newWords: count(entry.newWords),
        reviewedWordIds: Array.isArray(entry.reviewedWordIds) ? entry.reviewedWordIds : [],
        newWordIds: Array.isArray(entry.newWordIds) ? entry.newWordIds : [],
        quizzes: count(entry.quizzes),
        quizQuestions: count(entry.quizQuestions),
        quizCorrect: count(entry.quizCorrect),
        studySeconds: count(entry.studySeconds),
        listeningCompleted: entry.listeningCompleted === true,
        dailyChallengeCompleted: entry.dailyChallengeCompleted === true,
      }];
    }))
    : {};
  return {
    ...init,
    ...value,
    cards,
    onboardingComplete: typeof value.onboardingComplete === "boolean" ? value.onboardingComplete : true,
    learningSettingsUpdatedAt: typeof value.learningSettingsUpdatedAt === "number"
      ? value.learningSettingsUpdatedAt : 0,
    lessonProgress: value.lessonProgress && typeof value.lessonProgress === "object"
      ? Object.fromEntries(Object.entries(value.lessonProgress).flatMap(([id, entry]) => {
        if (!entry || typeof entry !== "object") return [];
        const progress = entry as Partial<LessonCompletion>;
        if (typeof progress.completedAt !== "number" || !Number.isFinite(progress.completedAt)) return [];
        return [[id, {
          completedAt: progress.completedAt,
          ...(typeof progress.score === "number" ? { score: progress.score } : {}),
          ...(typeof progress.total === "number" ? { total: progress.total } : {}),
        }] as const];
      }))
      : {},
    pendingReviews: Array.isArray(value.pendingReviews) ? value.pendingReviews.filter((entry): entry is PendingReview =>
      Boolean(entry && typeof entry === "object"
        && typeof entry.eventId === "string" && typeof entry.userId === "string"
        && typeof entry.wordId === "number"
        && ["again", "hard", "good", "easy"].includes(entry.rating)
        && ["review", "new", "quiz"].includes(entry.activityKind)
        && typeof entry.correct === "boolean")) : [],
    favorites: Array.isArray(value.favorites) ? value.favorites : [],
    notes: value.notes ?? {},
    activity,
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
type LearningSettingsRow = {
  current_hsk_level: number;
  interface_language: Lang;
  onboarding_completed_at: string | null;
  updated_at: string;
};
type LessonProgressRow = {
  lesson_id: string;
  completed_at: string;
  score: number | null;
  total: number | null;
};
type ReviewResultRow = {
  ease: number;
  interval_days: number;
  next_review: string;
  reviews: number;
  correct: number;
  incorrect: number;
  first_reviewed_at: string;
  last_reviewed_at: string;
};
export function useApp() {
  const [s, setS] = useState<State>(init);
  const [ready, setReady] = useState(false);
  const [storageKey, setStorageKey] = useState(KEY);
  const [syncError, setSyncError] = useState("");
  const syncingReviews = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    async function restore() {
      let userId: string | undefined;
      let migratedAnonymousProgress = false;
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
        const accountState = localStorage.getItem(key);
        if (userId && !accountState) {
          const anonymousState = localStorage.getItem(KEY);
          restored = anonymousState ? readState(KEY) : init;
          migratedAnonymousProgress = Boolean(anonymousState);
          if (migratedAnonymousProgress) localStorage.setItem(key, JSON.stringify(restored));
        } else {
          restored = readState(key);
        }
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
        if (!error) {
          const remoteIds = new Set((data ?? []).map(row => row.word_id));
          const cardRows = Object.entries(restored.cards).flatMap(([id, card]) => {
            const wordId = Number(id);
            return remoteIds.has(wordId) ? [] : [{
              user_id: userId,
              word_id: wordId,
              ease: card.ease,
              interval_days: card.interval,
              next_review: new Date(card.next).toISOString(),
              reviews: card.reviews,
              correct: card.correct,
              incorrect: card.incorrect,
              first_reviewed_at: card.firstReviewed ? new Date(card.firstReviewed).toISOString() : null,
              last_reviewed_at: card.lastReviewed ? new Date(card.lastReviewed).toISOString() : null,
            }];
          });
          if (cardRows.length) {
            const { error: migrationError } = await supabase.from("user_word_progress").upsert(cardRows);
            if (migrationError && active) setSyncError(`Could not migrate local review progress: ${migrationError.message}`);
          }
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
        if (!vocabularyError) {
          const remoteIds = new Set((vocabularyRows ?? []).map(row => row.word_id));
          const vocabularyIds = new Set([
            ...restored.favorites,
            ...Object.keys(restored.notes).map(Number).filter(Number.isFinite),
          ]);
          const newRows = [...vocabularyIds].flatMap(wordId => remoteIds.has(wordId) ? [] : [{
            user_id: userId,
            word_id: wordId,
            is_favorite: restored.favorites.includes(wordId),
            note: restored.notes[wordId] ?? "",
            updated_at: new Date().toISOString(),
          }]);
          if (newRows.length) {
            const { error: migrationError } = await supabase.from("user_vocabulary").upsert(newRows);
            if (migrationError && active) setSyncError(`Could not migrate local vocabulary: ${migrationError.message}`);
          }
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

        const { data: lessonRows, error: lessonError } = await supabase.from("user_lesson_progress")
          .select("lesson_id,completed_at,score,total");
        if (lessonError) {
          if (active) setSyncError(`Could not load lesson progress: ${lessonError.message}`);
        } else {
          const remoteLessons = lessonRows as LessonProgressRow[];
          const remoteProgress = Object.fromEntries(remoteLessons.map(row => [row.lesson_id, {
            completedAt: new Date(row.completed_at).getTime(),
            ...(row.score !== null && row.total !== null ? { score: row.score, total: row.total } : {}),
          }]));
          restored = { ...restored, lessonProgress: { ...restored.lessonProgress, ...remoteProgress } };
          const remoteIds = new Set(remoteLessons.map(row => row.lesson_id));
          const localRows = Object.entries(restored.lessonProgress).flatMap(([lessonId, progress]) =>
            remoteIds.has(lessonId) ? [] : [{
              user_id: userId,
              lesson_id: lessonId,
              completed_at: new Date(progress.completedAt).toISOString(),
              score: progress.score ?? null,
              total: progress.total ?? null,
              updated_at: new Date().toISOString(),
            }]);
          if (localRows.length) {
            const { error: migrationError } = await supabase.from("user_lesson_progress").upsert(localRows);
            if (migrationError && active) setSyncError(`Could not sync local lesson progress: ${migrationError.message}`);
          }
        }

        const { data: settingsRow, error: settingsError } = await supabase.from("user_learning_settings")
          .select("current_hsk_level,interface_language,onboarding_completed_at,updated_at")
          .maybeSingle();
        if (settingsError) {
          if (active) setSyncError(`Could not load learning settings: ${settingsError.message}`);
        } else if (settingsRow) {
          const remote = settingsRow as LearningSettingsRow;
          const remoteUpdatedAt = new Date(remote.updated_at).getTime();
          if (restored.learningSettingsUpdatedAt > remoteUpdatedAt) {
            const { error: settingsSaveError } = await supabase.from("user_learning_settings").upsert({
              user_id: userId,
              current_hsk_level: restored.level,
              interface_language: restored.lang,
              onboarding_completed_at: restored.onboardingComplete ? new Date(restored.learningSettingsUpdatedAt).toISOString() : null,
              updated_at: new Date(restored.learningSettingsUpdatedAt).toISOString(),
            });
            if (settingsSaveError && active) setSyncError(`Could not sync learning settings: ${settingsSaveError.message}`);
          } else {
            restored = {
              ...restored,
              level: remote.current_hsk_level,
              lang: remote.interface_language,
              onboardingComplete: Boolean(remote.onboarding_completed_at),
              learningSettingsUpdatedAt: remoteUpdatedAt,
            };
          }
        } else if (!settingsError) {
          if (data?.length) restored = { ...restored, onboardingComplete: true };
          if (migratedAnonymousProgress || restored.onboardingComplete) {
            const { error: settingsSaveError } = await supabase.from("user_learning_settings").upsert({
              user_id: userId,
              current_hsk_level: restored.level,
              interface_language: restored.lang,
              onboarding_completed_at: restored.onboardingComplete ? new Date().toISOString() : null,
            });
            if (settingsSaveError && active) setSyncError(`Could not sync learning settings: ${settingsSaveError.message}`);
          }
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

  const syncReview = useCallback(async (event: PendingReview) => {
    if (!supabase || syncingReviews.current.has(event.eventId)) return;
    syncingReviews.current.add(event.eventId);
    try {
      const { data: sessionData, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      if (sessionData.session?.user.id !== event.userId) return;
      const { data, error } = await supabase.rpc("record_word_review", {
        p_word_id: event.wordId,
        p_rating: event.rating,
        p_event_id: event.eventId,
      });
      if (error) throw new Error(`Saving word progress failed: ${errorText(error)}`);
      const row = (Array.isArray(data) ? data[0] : data) as ReviewResultRow | null;
      if (!row) throw new Error("Review RPC returned no saved progress.");
      const serverCard: Card = {
        ease: row.ease,
        interval: row.interval_days,
        next: new Date(row.next_review).getTime(),
        reviews: row.reviews,
        correct: row.correct,
        incorrect: row.incorrect,
        firstReviewed: new Date(row.first_reviewed_at).getTime(),
        lastReviewed: new Date(row.last_reviewed_at).getTime(),
      };
      if (event.activityKind !== "quiz") {
        const { error: activityError } = await supabase.rpc("record_review_activity", {
          p_event_id: event.eventId,
          p_word_id: event.wordId,
          p_correct: event.correct,
        });
        if (activityError) throw new Error(`Recording review activity failed: ${errorText(activityError)}`);
      }
      setS(previous => ({
        ...previous,
        cards: serverCard.reviews >= (previous.cards[event.wordId]?.reviews ?? 0)
          ? { ...previous.cards, [event.wordId]: serverCard }
          : previous.cards,
        pendingReviews: previous.pendingReviews.filter(item => item.eventId !== event.eventId),
      }));
      setSyncError(previous => previous.startsWith("Could not sync review:") ? "" : previous);
    } catch (error) {
      setSyncError(`Could not sync review: ${errorText(error)}`);
    } finally {
      syncingReviews.current.delete(event.eventId);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const syncPending = () => {
      for (const event of s.pendingReviews) void syncReview(event);
    };
    syncPending();
    window.addEventListener("online", syncPending);
    return () => window.removeEventListener("online", syncPending);
  }, [ready, s.pendingReviews, syncReview]);

  const set = (patch: Partial<State>) => setS(previous => ({ ...previous, ...patch }));
  const updateLearningSettings = async (level: number, lang: Lang, onboardingComplete = true) => {
    const updatedAt = Date.now();
    const next = {
      ...s,
      level,
      lang,
      onboardingComplete,
      learningSettingsUpdatedAt: updatedAt,
    };
    setS(previous => ({
      ...previous,
      level,
      lang,
      onboardingComplete,
      learningSettingsUpdatedAt: updatedAt,
    }));
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch (error) {
      setSyncError(`Could not save local learning settings: ${errorText(error)}`);
    }

    if (!supabase) return;
    void (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const userId = data.session?.user.id;
      if (!userId) return;
      const { error: saveError } = await supabase.from("user_learning_settings").upsert({
        user_id: userId,
        current_hsk_level: level,
        interface_language: lang,
        onboarding_completed_at: onboardingComplete ? new Date(updatedAt).toISOString() : null,
        updated_at: new Date(updatedAt).toISOString(),
      });
      if (saveError) throw saveError;
    })().catch(error => setSyncError(`Could not sync learning settings: ${errorText(error)}`));
  };
  const completeLesson = (
    lessonId: string,
    result?: { score: number; total: number },
  ) => {
    const completedAt = Date.now();
    const completion: LessonCompletion = {
      completedAt,
      ...(result ? { score: result.score, total: result.total } : {}),
    };
    setS(previous => ({
      ...previous,
      lessonProgress: { ...previous.lessonProgress, [lessonId]: completion },
    }));
    void (async () => {
      if (!supabase) return;
      const { data, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      const userId = data.session?.user.id;
      if (!userId) return;
      const { error } = await supabase.from("user_lesson_progress").upsert({
        user_id: userId,
        lesson_id: lessonId,
        completed_at: new Date(completedAt).toISOString(),
        score: result?.score ?? null,
        total: result?.total ?? null,
        updated_at: new Date(completedAt).toISOString(),
      });
      if (error) throw error;
    })().catch(error => setSyncError(`Could not sync lesson progress: ${errorText(error)}`));
  };
  const answer = (id: number, rating: Recall | boolean, activityKind: "review" | "new" | "quiz" = "review") => {
    const date = today();
    const correct = rating === true || rating === "hard" || rating === "good" || rating === "easy";
    const recall: Recall = typeof rating === "boolean" ? rating ? "good" : "again" : rating;
    setS(previous => {
      const daily = previous.daily.date === date ? previous.daily : emptyDaily(date);
      const card = review(previous.cards[id], rating);
      const firstCorrectToday = correct && !daily.reviewedIds.includes(id);
      const rewardableCorrect = firstCorrectToday && activityKind !== "quiz";
      const requestedReviewXp = rewardableCorrect ? previous.cards[id] ? 3 : 5 : 0;
      const reviewXp = Math.min(requestedReviewXp, Math.max(0, 60 - daily.reviewXp));
      const isReview = activityKind === "review";
      const reviews = daily.reviews + (isReview ? 1 : 0);
      const missionReward = !daily.missionClaimed && reviews >= 10;
      const streak = previous.last === date ? previous.streak : previous.last === previousDay(date) ? previous.streak + 1 : 1;
      const activity = previous.activity[date] ?? emptyActivity();
      const newWordIds = activityKind === "new" && !activity.newWordIds.includes(id)
        ? [...activity.newWordIds, id]
        : activity.newWordIds;
      const reviewedWordIds = isReview && !activity.reviewedWordIds.includes(id)
        ? [...activity.reviewedWordIds, id]
        : activity.reviewedWordIds;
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
          reviewedIds: rewardableCorrect ? [...daily.reviewedIds, id] : daily.reviewedIds,
        },
        activity: {
          ...previous.activity,
          [date]: {
            ...activity,
            reviews: activity.reviews + (isReview ? 1 : 0),
            correct: activity.correct + (correct ? 1 : 0),
            reviewedWordIds,
            newWords: newWordIds.length,
            newWordIds,
          },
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
      const event: PendingReview = {
        eventId: crypto.randomUUID(),
        userId,
        wordId: id,
        rating: recall,
        activityKind,
        correct,
      };
      setS(previous => previous.pendingReviews.some(item => item.eventId === event.eventId)
        ? previous
        : { ...previous, pendingReviews: [...previous.pendingReviews, event] });
    })().catch(error => setSyncError(`Could not queue review for sync: ${errorText(error)}`));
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
  const recordQuiz = (
    mode: QuizMode,
    score: number,
    total: number,
    dailyStep?: "listening" | "challenge",
    friendChallengeId?: string | null,
  ) => {
    const record: QuizRecord = { id: crypto.randomUUID(), mode, score, total, createdAt: Date.now() };
    setS(previous => {
      const date = today();
      const daily = previous.daily.date === date ? previous.daily : emptyDaily(date);
      const qualifies = total > 0 && score / total >= 0.6;
      const rewardQuiz = qualifies && !daily.quizRewardedModes.includes(mode);
      const activity = previous.activity[date] ?? emptyActivity();
      return {
        ...previous,
        xp: previous.xp + (rewardQuiz ? 20 : 0),
        daily: {
          ...daily,
          quizzes: daily.quizzes + 1,
          quizRewardedModes: rewardQuiz ? [...daily.quizRewardedModes, mode] : daily.quizRewardedModes,
        },
        activity: {
          ...previous.activity,
          [date]: {
            ...activity,
            quizzes: activity.quizzes + 1,
            quizQuestions: activity.quizQuestions + total,
            quizCorrect: activity.quizCorrect + score,
            listeningCompleted: activity.listeningCompleted || dailyStep === "listening",
            dailyChallengeCompleted: activity.dailyChallengeCompleted || dailyStep === "challenge",
          },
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
      const { data: quiz, error } = await supabase.from("quiz_sessions").insert({
        user_id: userId, mode, level: s.level, score, total, friend_challenge_id: friendChallengeId ?? null,
      }).select("id").single();
      if (error) throw error;
      const { error: activityError } = await supabase.rpc("record_quiz_activity", { p_quiz_id: quiz.id });
      if (activityError) throw activityError;
      if (friendChallengeId) {
        const { error: challengeError } = await supabase.rpc("record_friend_challenge_attempt", {
          p_challenge_id: friendChallengeId,
          p_quiz_id: quiz.id,
        });
        if (challengeError) throw challengeError;
      }
    })().catch(error => setSyncError(`Could not sync quiz result: ${errorText(error)}`));
  };

  const recordStudySeconds = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const date = today();
    setS(previous => {
      const activity = previous.activity[date] ?? emptyActivity();
      return {
        ...previous,
        activity: {
          ...previous.activity,
          [date]: { ...activity, studySeconds: activity.studySeconds + Math.floor(seconds) },
        },
      };
    });
    void (async () => {
      if (!supabase) return;
      const { data, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      if (!data.session?.user.id) return;
      const { error } = await supabase.rpc("record_study_seconds", { p_seconds: Math.floor(seconds) });
      if (error) throw error;
    })().catch(error => setSyncError(`Could not sync study time: ${errorText(error)}`));
  };

  return {
    s, ready, set, updateLearningSettings, completeLesson, answer,
    toggleFavorite, saveNote, recordQuiz, recordStudySeconds, syncError,
  };
}
