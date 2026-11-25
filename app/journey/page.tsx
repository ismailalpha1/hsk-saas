"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import { useApp } from "@/lib/store";
import { T } from "@/lib/i18n";
import { isMastered } from "@/lib/srs";
import { loadWords, Word } from "@/lib/words";

const LEVELS = [1, 2, 3, 4, 5, 6];

export default function Journey() {
  const { s, set, ready, syncError } = useApp();
  const t = T[s.lang];
  const [wordsByLevel, setWordsByLevel] = useState<Record<number, Word[]>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all(LEVELS.map(async level => [level, await loadWords(level)] as const))
      .then(entries => { if (active) setWordsByLevel(Object.fromEntries(entries)); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, []);

  if (!ready) return <main className="loading-screen" aria-live="polite">…</main>;
  return (
    <>
      <Header s={s} />
      <main className="page-shell">
        <section className="page-intro">
          <p className="eyebrow">{t.journey}</p>
          <h1>{t.title}</h1>
          <p className="muted">{t.sub}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}
        <div className="journey-list">
          {LEVELS.map(level => {
            const words = wordsByLevel[level] ?? [];
            const studied = words.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0).length;
            const mastered = words.filter(word => isMastered(s.cards[word.id])).length;
            const percent = words.length ? Math.round(studied / words.length * 100) : 0;
            const available = words.length > 0;
            return (
              <article className={`journey-card ${s.level === level ? "current" : ""} ${available ? "" : "muted-card"}`} key={level}>
                <div className="journey-level-mark">{String(level).padStart(2, "0")}</div>
                <div className="journey-card-content">
                  <div className="section-heading">
                    <div><p className="eyebrow">{available ? t.unlocked : t.unavailable}</p><h2>HSK {level}</h2></div>
                    <span className="level-count">{words.length} {t.levelWords}</span>
                  </div>
                  {available ? (
                    <>
                      <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                        <i style={{ width: `${percent}%` }} />
                      </div>
                      <div className="journey-metrics">
                        <span>{studied} {t.wordsLearned}</span>
                        <span>{mastered} {t.wordsMastered}</span>
                        <strong>{percent}%</strong>
                      </div>
                      <div className="hero-actions">
                        <button className={s.level === level ? "selected" : ""} onClick={() => set({ level })}>
                          {s.level === level ? t.continue : `${t.level} · HSK ${level}`}
                        </button>
                        <Link className="btn on" href="/learn" onClick={() => set({ level })}>{t.startReview}</Link>
                      </div>
                    </>
                  ) : <p className="muted">{t.unavailable}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </>
  );
}
