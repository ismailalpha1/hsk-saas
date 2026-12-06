"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { getDailyTargets, SESSION_DURATIONS, SESSION_PLANS } from "@/lib/daily-session";
import type { SessionDuration } from "@/lib/daily-session";
import { isDue } from "@/lib/srs";
import { useApp } from "@/lib/store";
import { loadWords, Word } from "@/lib/words";

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function DailySession() {
  const { s, ready, syncError } = useApp();
  const t = T[s.lang];
  const [duration, setDuration] = useState<SessionDuration>(15);
  const [words, setWords] = useState<Word[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadWords(s.level).then(result => { if (active) setWords(result); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [s.level]);

  const plan = SESSION_PLANS[duration];
  const dueWords = useMemo(() => words.filter(word => s.cards[word.id] && isDue(s.cards[word.id])), [words, s.cards]);
  const newWords = useMemo(() => words.filter(word => !s.cards[word.id]), [words, s.cards]);
  const activity = s.activity[localDate()];
  const wordIds = useMemo(() => new Set(words.map(word => word.id)), [words]);
  const reviewedIds = (activity?.reviewedWordIds ?? []).filter(id => wordIds.has(id));
  const newWordIds = (activity?.newWordIds ?? []).filter(id => wordIds.has(id));
  const targets = getDailyTargets(duration, dueWords.map(word => word.id), newWords.map(word => word.id), reviewedIds, newWordIds);
  const reviewsDone = targets.reviewDone;
  const reviewTarget = targets.reviewTarget;
  const newWordsDone = targets.newDone;
  const newTarget = targets.newTarget;
  const listeningDone = activity?.listeningCompleted ?? false;
  const challengeDone = activity?.dailyChallengeCompleted ?? false;
  const progressParts = [
    reviewTarget ? reviewsDone / reviewTarget : 1,
    newTarget ? newWordsDone / newTarget : 1,
    listeningDone ? 1 : 0,
    challengeDone ? 1 : 0,
  ];
  const progress = Math.round(progressParts.reduce((sum, value) => sum + value, 0) / progressParts.length * 100);
  const steps = [
    {
      id: "review", title: t.reviewDueTitle, detail: t.dueWordsDetail,
      count: reviewsDone, target: reviewTarget, minutes: plan.times[0],
      href: `/learn?kind=review&count=${reviewTarget}&minutes=${plan.times[0]}`,
      done: reviewsDone >= reviewTarget,
      icon: "↻",
    },
    {
      id: "new", title: t.learnNewWordsTitle, detail: t.currentLevelWords,
      count: newWordsDone, target: newTarget, minutes: plan.times[1],
      href: `/learn?kind=new&count=${newTarget}&minutes=${plan.times[1]}`,
      done: newWordsDone >= newTarget,
      icon: "字",
    },
    {
      id: "listening", title: t.listeningChallengeTitle, detail: t.spokenChineseDetail,
      count: listeningDone ? plan.listening : 0, target: plan.listening, minutes: plan.times[2],
      href: `/quiz?mode=listening&daily=listening&count=${plan.listening}`,
      done: listeningDone,
      icon: "♫",
    },
    {
      id: "challenge", title: t.dailyChallengeTitle, detail: t.bonusXpDetail,
      count: challengeDone ? plan.challenge : 0, target: plan.challenge, minutes: plan.times[3],
      href: `/quiz?mode=meaning&daily=challenge&count=${plan.challenge}`,
      done: challengeDone,
      icon: "✦",
    },
  ];
  const estimatedTotal = plan.times.reduce((sum, minutes) => sum + minutes, 0);

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell daily-session-page">
        <section className="daily-session-hero">
          <div className="daily-session-heading">
            <p className="eyebrow">HSK {s.level} · {t.todayProgress}</p>
            <h1>{t.dailySession}</h1>
            <p className="muted">{t.estimatedTime}: <strong>{estimatedTotal} {t.minutes}</strong></p>
          </div>
          <div className="duration-picker" role="group" aria-label={t.sessionLength}>
            {SESSION_DURATIONS.map(value => <button key={value} className={duration === value ? "selected" : ""}
              aria-pressed={duration === value} onClick={() => setDuration(value)}>
              <strong>{value} {t.minutes}</strong>
              <small>{value === 5 ? t.quick : value === 15 ? t.recommended : t.intensive}</small>
            </button>)}
          </div>
        </section>

        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        <section className="panel daily-overview">
          <div className="section-heading">
            <div><p className="eyebrow">{t.todayProgress}</p><h2>{progress}%</h2></div>
            <span className="level-count">{s.streak} 🔥 · {s.xp} XP</span>
          </div>
          <div className="progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${progress}%` }} />
          </div>
          <p className="muted">{t.missionProgress.replace("{count}", String(activity?.reviews ?? 0))}</p>
        </section>

        <section className="daily-steps" aria-label={t.dailySession}>
          {steps.map((step, index) => (
            <article className={`daily-step ${step.done ? "step-done" : ""}`} key={step.id}>
              <span className="daily-step-icon" aria-hidden="true">{step.done ? "✓" : step.icon}</span>
              <div className="daily-step-content">
                <div className="daily-step-heading">
                  <div><p className="eyebrow">{String(index + 1).padStart(2, "0")}</p><h2>{step.title}</h2></div>
                  <span className="step-time">{step.minutes} {t.minutes}</span>
                </div>
                <p className="muted">{step.detail}</p>
                <div className="step-progress-row">
                  <span>{step.count} / {step.target}</span>
                  <div className="mini-track"><i style={{ width: `${step.target ? Math.min(100, step.count / step.target * 100) : 100}%` }} /></div>
                  {step.done ? <span className="step-complete">{t.stepComplete}</span>
                    : <Link className="btn on step-action" href={step.href}>{t.stepStart} <span aria-hidden="true">→</span></Link>}
                </div>
              </div>
            </article>
          ))}
        </section>
        <div className="session-footer">
          <p>{t.mission}: <strong>{s.daily.missionClaimed ? t.stepComplete : t.missionProgress.replace("{count}", String(s.daily.reviews))}</strong></p>
          <Link className="text-button" href="/dashboard">{t.dashboard} →</Link>
        </div>
      </main>
    </>
  );
}
