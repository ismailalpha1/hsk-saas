"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/store";
import { T } from "@/lib/i18n";
import { isDue, isMastered } from "@/lib/srs";
import { loadWords, Word } from "@/lib/words";
import Header from "@/components/Header";

const LEVELS = [1, 2, 3, 4, 5, 6];
const LANGS = [["en", "English"], ["ar", "العربية"], ["fr", "Français"]] as const;
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function Home() {
  const { s, set, ready, syncError } = useApp();
  const t = T[s.lang];
  const [wordsByLevel, setWordsByLevel] = useState<Record<number, Word[]>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all(LEVELS.map(async level => [level, await loadWords(level)] as const))
      .then(entries => {
        if (active) setWordsByLevel(Object.fromEntries(entries));
      })
      .catch(reason => {
        if (active) setError(`${t.searchError} ${String(reason)}`);
      });
    return () => { active = false; };
  }, [t.searchError]);

  const words = wordsByLevel[s.level] ?? [];
  const studied = useMemo(() => words.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0), [words, s.cards]);
  const mastered = useMemo(() => words.filter(word => isMastered(s.cards[word.id])), [words, s.cards]);
  const due = useMemo(() => studied.filter(word => isDue(s.cards[word.id])), [studied, s.cards]);
  const loadedWords = Object.values(wordsByLevel).flat();
  const totalStudied = loadedWords.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0).length;
  const totalMastered = loadedWords.filter(word => isMastered(s.cards[word.id])).length;
  const progress = s.daily.date === today() ? Math.min(s.daily.reviews, 10) : 0;
  const learnerLevel = Math.floor(s.xp / 100) + 1;
  const rank = t.ranks[Math.min(learnerLevel - 1, t.ranks.length - 1)];

  if (!ready) return <main className="loading-screen" aria-live="polite">…</main>;
  return (
    <>
      <Header s={s} />
      <main className="dashboard page-shell">
        <section className="hero-panel">
          <div>
            <p className="eyebrow">{t.welcome}</p>
            <h1>{t.title}</h1>
            <p className="muted">{t.sub}</p>
            <div className="hero-actions">
              <Link className="btn on" href="/learn">{t.startSession}</Link>
              <Link className="btn" href="/journey">{t.journey}</Link>
            </div>
          </div>
          <div className="hero-mark" aria-hidden="true">学</div>
        </section>

        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        <section className="stats-grid" aria-label={t.progress}>
          <article className="stat-card"><span className="stat-icon">字</span><p>{t.wordsLearned}</p><strong>{totalStudied}</strong><small>{t.levelWords}</small></article>
          <article className="stat-card"><span className="stat-icon">✓</span><p>{t.wordsMastered}</p><strong>{totalMastered}</strong><small>{t.mastered}</small></article>
          <article className="stat-card"><span className="stat-icon">↻</span><p>{t.due}</p><strong>{due.length}</strong><small>HSK {s.level}</small></article>
          <article className="stat-card"><span className="stat-icon">✦</span><p>{t.xpLevel}</p><strong>{rank}</strong><small>LV {learnerLevel} · {s.xp % 100}/100 {t.xp}</small><div className="mini-track xp-track"><i style={{ width: `${s.xp % 100}%` }} /></div></article>
        </section>

        <section className="dashboard-grid">
          <article className="panel mission-panel">
            <div className="section-heading">
              <div><p className="eyebrow">{t.dailyGoal}</p><h2>{t.mission}</h2></div>
              <span className="mission-badge">+25 XP</span>
            </div>
            <div className="progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={10}>
              <i style={{ width: `${progress * 10}%` }} />
            </div>
            <p className="muted">{t.missionProgress.replace("{count}", String(progress))}</p>
            {s.daily.missionClaimed && s.daily.date === today() && <p className="success-text">✓ {t.sessionComplete}</p>}
          </article>
          <article className="panel level-picker">
            <div className="section-heading"><div><p className="eyebrow">{t.level}</p><h2>HSK {s.level}</h2></div><span className="level-count">{words.length} {t.levelWords}</span></div>
            <p className="muted">{t.levelProgress}: {words.length ? Math.round(studied.length / words.length * 100) : 0}%</p>
            <div className="level-select" aria-label={t.chooseLevel}>
              {LEVELS.map(level => {
                const count = wordsByLevel[level]?.length ?? 0;
                return <button key={level} className={s.level === level ? "level-chip selected" : "level-chip"}
                  disabled={!count} aria-pressed={s.level === level} title={count ? `${count} words` : t.unavailable}
                  onClick={() => set({ level })}>HSK {level}</button>;
              })}
            </div>
          </article>
        </section>

        <section className="panel journey-preview">
          <div className="section-heading">
            <div><p className="eyebrow">{t.journey}</p><h2>{t.chooseLevel}</h2></div>
            <Link href="/journey">{t.continue} <span aria-hidden="true">→</span></Link>
          </div>
          {error ? <p className="muted">{t.searchError}</p> : (
            <div className="level-path">
              {LEVELS.map((level, index) => {
                const levelWords = wordsByLevel[level] ?? [];
                const levelStudied = levelWords.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0).length;
                const available = levelWords.length > 0;
                return (
                  <article className={`path-node ${available ? "available" : "unavailable"}`} key={level}>
                    <span className="path-number">{available ? `0${level}` : "—"}</span>
                    <div className="path-copy">
                      <strong>HSK {level}</strong>
                      <small>{available ? `${levelStudied}/${levelWords.length} · ${t.wordsLearned}` : t.unavailable}</small>
                      {available && <div className="mini-track"><i style={{ width: `${levelStudied / levelWords.length * 100}%` }} /></div>}
                    </div>
                    {index < LEVELS.length - 1 && <span className="path-connector" aria-hidden="true" />}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel language-panel">
          <div><p className="eyebrow">{t.lang}</p><h2>{LANGS.find(([key]) => key === s.lang)?.[1]}</h2></div>
          <div className="language-switch" role="group" aria-label={t.lang}>
            {LANGS.map(([key, name]) => <button key={key} className={s.lang === key ? "selected" : ""}
              aria-pressed={s.lang === key} onClick={() => set({ lang: key })}>{name}</button>)}
          </div>
        </section>

        <section className="panel recent-panel">
          <div className="section-heading">
            <div><p className="eyebrow">{t.progress}</p><h2>{t.recentQuizzes}</h2></div>
            <Link href="/quiz">{t.continue} <span aria-hidden="true">→</span></Link>
          </div>
          {s.history.length ? <div className="recent-list">
            {s.history.slice(0, 5).map(result => <article className="recent-row" key={result.id}>
              <span className="recent-mode">{t[result.mode]}</span>
              <span>{result.score}/{result.total}</span>
              <time dateTime={new Date(result.createdAt).toISOString()}>
                {new Intl.DateTimeFormat(s.lang === "ar" ? "ar" : s.lang === "fr" ? "fr" : "en", { dateStyle: "medium" }).format(result.createdAt)}
              </time>
            </article>)}
          </div> : <p className="muted recent-empty">{t.noQuizzes}</p>}
        </section>
      </main>
    </>
  );
}
