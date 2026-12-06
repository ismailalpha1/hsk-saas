"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { isDue, isMastered } from "@/lib/srs";
import { useApp } from "@/lib/store";
import { loadWords, Word } from "@/lib/words";

const LEVELS = [1, 2, 3, 4, 5, 6];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function Statistics() {
  const { s, ready, syncError } = useApp();
  const t = T[s.lang];
  const [wordsByLevel, setWordsByLevel] = useState<Record<number, Word[]>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all(LEVELS.map(async level => [level, await loadWords(level)] as const))
      .then(entries => { if (active) setWordsByLevel(Object.fromEntries(entries)); })
      .catch(reason => { if (active) setError(`${t.searchError} ${String(reason)}`); });
    return () => { active = false; };
  }, [t.searchError]);

  const allWords = Object.values(wordsByLevel).flat();
  const stats = useMemo(() => {
    const encountered = allWords.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0);
    const mastered = encountered.filter(word => isMastered(s.cards[word.id]));
    const due = encountered.filter(word => isDue(s.cards[word.id]));
    const weak = encountered
      .filter(word => word.level === s.level && (s.cards[word.id]?.incorrect ?? 0) >= 2)
      .sort((a, b) => (s.cards[b.id]?.incorrect ?? 0) - (s.cards[a.id]?.incorrect ?? 0));
    const reviewCount = encountered.reduce((sum, word) => sum + (s.cards[word.id]?.reviews ?? 0), 0);
    const correctCount = encountered.reduce((sum, word) => sum + (s.cards[word.id]?.correct ?? 0), 0);
    const quizQuestions = s.history.reduce((sum, quiz) => sum + quiz.total, 0);
    const quizCorrect = s.history.reduce((sum, quiz) => sum + quiz.score, 0);
    const week = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - (6 - index));
      const key = dateKey(date);
      const activity = s.activity[key];
      const historyForDay = s.history.filter(quiz => dateKey(new Date(quiz.createdAt)) === key);
      const historicalQuestions = historyForDay.reduce((sum, quiz) => sum + quiz.total, 0);
      const questions = Math.max(activity?.quizQuestions ?? 0, historicalQuestions);
      const interactions = (activity?.reviews ?? 0) + questions;
      return {
        key,
        label: new Intl.DateTimeFormat(s.lang === "ar" ? "ar" : s.lang === "fr" ? "fr" : "en", { weekday: "short" }).format(date),
        interactions,
        studySeconds: activity?.studySeconds ?? 0,
      };
    });
    const maxInteractions = Math.max(1, ...week.map(day => day.interactions));
    const activeDays = week.filter(day => day.interactions > 0 || day.studySeconds > 0).length;
    return {
      encountered, mastered, due, weak, reviewCount, correctCount, quizQuestions, quizCorrect,
      retention: reviewCount ? Math.round(correctCount / reviewCount * 100) : 0,
      quizAccuracy: quizQuestions ? Math.round(quizCorrect / quizQuestions * 100) : 0,
      learning: Math.max(0, encountered.length - mastered.length),
      studySeconds: Object.values(s.activity).reduce((sum, activity) => sum + activity.studySeconds, 0),
      week, maxInteractions, activeDays,
    };
  }, [allWords, s.cards, s.activity, s.history, s.lang, s.level]);

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell stats-page">
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.progress} · HSK {s.level}</p>
          <h1>{t.statistics}</h1>
          <p className="muted">{t.sub}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        <section className="stats-grid stats-overview" aria-label={t.vocabularyHealth}>
          <article className="stat-card"><span className="stat-icon">%</span><p>{t.retentionRate}</p><strong>{stats.retention}%</strong></article>
          <article className="stat-card"><span className="stat-icon">字</span><p>{t.totalEncountered}</p><strong>{stats.encountered.length}</strong></article>
          <article className="stat-card"><span className="stat-icon">✓</span><p>{t.wordsMastered}</p><strong>{stats.mastered.length}</strong></article>
          <article className="stat-card"><span className="stat-icon">↻</span><p>{t.wordsToReview}</p><strong>{stats.due.length}</strong></article>
          <article className="stat-card"><span className="stat-icon">⌛</span><p>{t.studyTime}</p><strong>{Math.floor(stats.studySeconds / 3600)}h {Math.floor(stats.studySeconds % 3600 / 60)}m</strong></article>
          <article className="stat-card"><span className="stat-icon">◎</span><p>{t.quizAccuracy}</p><strong>{stats.quizAccuracy}%</strong></article>
        </section>

        <div className="stats-layout">
          <section className="panel weekly-panel">
            <div className="section-heading">
              <div><p className="eyebrow">{t.progress}</p><h2>{t.weeklyStatistics}</h2></div>
              <span className="level-count">{stats.activeDays}/7 {t.activeDays}</span>
            </div>
            <div className="activity-chart" role="img" aria-label={t.weeklyActivity}>
              {stats.week.map(day => <div className="activity-day" key={day.key} aria-label={`${day.label}: ${day.interactions}`}>
                <span className="activity-value">{day.interactions || ""}</span>
                <div className="activity-bar-track"><i style={{ height: `${day.interactions ? Math.max(8, day.interactions / stats.maxInteractions * 100) : 0}%` }} /></div>
                <span className="activity-label">{day.label}</span>
              </div>)}
            </div>
            <div className="weekly-summary">
              <div><strong>{stats.activeDays}/7</strong><span>{t.consistency}</span></div>
              <div><strong>{Math.floor(stats.week.reduce((sum, day) => sum + day.studySeconds, 0) / 60)} min</strong><span>{t.studyTime}</span></div>
            </div>
          </section>

          <section className="panel health-panel">
            <div className="section-heading">
              <div><p className="eyebrow">HSK {s.level}</p><h2>{t.vocabularyHealth}</h2></div>
              {stats.weak.length > 0 && <Link href={`/learn?kind=weak&count=${Math.min(stats.weak.length, 30)}`}>{t.practiceWeakWords} →</Link>}
            </div>
            <div className="health-breakdown">
              <div><span>{t.retentionRate}</span><strong>{stats.retention}%</strong></div>
              <div><span>{t.wordsMastered}</span><strong>{stats.mastered.length}</strong></div>
              <div><span>{t.learning}</span><strong>{stats.learning}</strong></div>
              <div><span>{t.weakWords}</span><strong>{stats.weak.length}</strong></div>
            </div>
            <p className="muted small-text">{t.totalEncountered}: {stats.encountered.length} · {t.quizAccuracy}: {stats.quizAccuracy}%</p>
          </section>
        </div>

        <section className="panel hsk-progress-panel">
          <div className="section-heading"><div><p className="eyebrow">{t.journey}</p><h2>{t.hskProgress}</h2></div><Link href="/journey">{t.continue} →</Link></div>
          <div className="hsk-progress-list">
            {LEVELS.map(level => {
              const levelWords = wordsByLevel[level] ?? [];
              const studied = levelWords.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0).length;
              return <div className="hsk-progress-row" key={level}>
                <span>HSK {level}</span>
                <div className="mini-track"><i style={{ width: `${levelWords.length ? studied / levelWords.length * 100 : 0}%` }} /></div>
                <small>{levelWords.length ? `${studied}/${levelWords.length}` : t.unavailable}</small>
              </div>;
            })}
          </div>
        </section>

        <section className="panel weak-words-panel">
          <div className="section-heading">
            <div><p className="eyebrow">{t.practiceWeakWords}</p><h2>{t.weakWords}</h2></div>
            {stats.weak.length > 0 && <Link className="btn on" href={`/learn?kind=weak&count=${Math.min(stats.weak.length, 30)}`}>{t.practiceWeakWords}</Link>}
          </div>
          {stats.weak.length ? <div className="weak-word-list">
            {stats.weak.slice(0, 10).map(word => <article className="weak-word-row" key={word.id}>
              <span className="weak-hanzi" lang="zh">{word.hanzi}</span>
              <span className="weak-word-meaning"><strong>{word.pinyin}</strong><small>{word.tr[s.lang]}</small></span>
              <span className="weak-misses">{s.cards[word.id]?.incorrect} ×</span>
            </article>)}
          </div> : <p className="muted">{t.noWeakWords}</p>}
        </section>
      </main>
    </>
  );
}
