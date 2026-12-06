"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/Header";
import { T } from "@/lib/i18n";
import { Card, isDue, Recall } from "@/lib/srs";
import { useApp } from "@/lib/store";
import { buildCourse, lessonAvailability } from "@/lib/course";
import { loadWords, speak, Word } from "@/lib/words";
import { BrandIcon } from "@/components/BrandAsset";
import LoadingScreen from "@/components/LoadingScreen";

const ratings: Recall[] = ["again", "hard", "good", "easy"];
const SESSION_MINUTES = [5, 15, 30];

export default function Learn() {
  const { s, ready, answer, recordStudySeconds, syncError } = useApp();
  const t = T[s.lang];
  const [words, setWords] = useState<Word[]>([]);
  const [queue, setQueue] = useState<Word[]>([]);
  const [flip, setFlip] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [started, setStarted] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [sessionKind, setSessionKind] = useState<"review" | "new" | "weak" | "mixed">("mixed");
  const [targetLimit, setTargetLimit] = useState(30);
  const [fromDailyPlan, setFromDailyPlan] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [xpAtStart, setXpAtStart] = useState(0);
  const [planned, setPlanned] = useState(0);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState("");
  const studyRecorded = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const kind = params.get("kind");
    const count = Number(params.get("count"));
    const duration = Number(params.get("minutes"));
    const requestedLesson = params.get("lesson");
    if (requestedLesson) setLessonId(requestedLesson);
    if (kind === "review" || kind === "new" || kind === "weak") {
      setSessionKind(kind);
      setFromDailyPlan(kind === "review" || kind === "new");
    }
    if (Number.isInteger(count) && count > 0) setTargetLimit(Math.min(count, 30));
    if (Number.isInteger(duration) && duration > 0 && duration <= 30) setMinutes(duration);
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    loadWords(s.level)
      .then(result => { if (active) setWords(result); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [s.level]);

  const course = useMemo(() => buildCourse(s.level, words), [s.level, words]);
  const lessonEntry = useMemo(() => course.flatMap((unit, unitIndex) => unit.lessons.map((lesson, lessonIndex) => ({
    lesson, unit, unitIndex, lessonIndex,
  }))).find(entry => entry.lesson.id === lessonId), [course, lessonId]);
  const lessonUnitUnlocked = lessonEntry
    ? lessonEntry.unitIndex === 0 || Boolean(s.lessonProgress[course[lessonEntry.unitIndex - 1].assessmentId])
    : false;
  const lessonLocked = Boolean(lessonEntry && lessonAvailability(
    lessonEntry.unit, lessonEntry.lessonIndex, lessonUnitUnlocked, s.lessonProgress,
  ) === "locked");

  const orderedSession = useMemo(() => {
    if (lessonId) {
      if (!lessonEntry || lessonLocked) return [];
      const lessonWords = new Set(lessonEntry.lesson.wordIds);
      return words.filter(word => lessonWords.has(word.id));
    }
    const now = Date.now();
    const due: Word[] = [];
    const fresh: Word[] = [];
    const weak: Word[] = [];
    for (const word of words) {
      const card: Card | undefined = s.cards[word.id];
      if (!card) fresh.push(word);
      else {
        if (isDue(card)) due.push(word);
        if (card.incorrect >= 2) weak.push(word);
      }
    }
    due.sort((a, b) => (s.cards[a.id]?.next ?? now) - (s.cards[b.id]?.next ?? now));
    weak.sort((a, b) => (s.cards[b.id]?.incorrect ?? 0) - (s.cards[a.id]?.incorrect ?? 0));
    if (sessionKind === "review") return due;
    if (sessionKind === "new") return fresh;
    if (sessionKind === "weak") return weak;
    return [...due, ...fresh];
  }, [words, s.cards, sessionKind, lessonId, lessonEntry, lessonLocked, s.level]);

  const start = () => {
    const session = orderedSession.slice(0, targetLimit);
    setQueue(session);
    setReviewed(0);
    setCorrect(0);
    setFlip(false);
    setPlanned(session.length);
    setXpAtStart(s.xp);
    setRemainingSeconds(minutes * 60);
    setTimedOut(false);
    studyRecorded.current = false;
    setStarted(true);
  };

  const rate = useCallback((rating: Recall) => {
    const word = queue[0];
    if (!word) return;
    const gotIt = rating !== "again";
    answer(word.id, rating, sessionKind === "new" ? "new" : "review");
    setReviewed(value => value + 1);
    setCorrect(value => value + (gotIt ? 1 : 0));
    setQueue(value => value.slice(1));
    setFlip(false);
  }, [answer, queue, sessionKind]);

  useEffect(() => {
    if (!started || queue.length === 0) return;
    if (remainingSeconds <= 0) {
      setQueue([]);
      setTimedOut(true);
      return;
    }
    const timer = window.setTimeout(() => setRemainingSeconds(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [started, queue.length, remainingSeconds]);

  useEffect(() => {
    if (!started) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" && !flip && queue.length) {
        event.preventDefault();
        setFlip(true);
      } else if (flip && ["1", "2", "3", "4"].includes(event.key)) {
        rate(ratings[Number(event.key) - 1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [started, flip, queue, rate]);

  const word = queue[0];
  const finished = started && queue.length === 0;
  const accuracy = reviewed ? Math.round(correct / reviewed * 100) : 0;
  const sessionTitle = sessionKind === "new" ? t.learnNewWordsTitle
    : sessionKind === "weak" ? t.weakWords
      : sessionKind === "review" ? t.reviewDueTitle : t.startSession;
  const lesson = lessonEntry?.lesson;
  const displayTitle = lesson ? `${t.lesson} ${lesson.number} · HSK ${s.level}` : sessionTitle;

  useEffect(() => {
    if (!finished || studyRecorded.current) return;
    studyRecorded.current = true;
    recordStudySeconds(minutes * 60 - remainingSeconds);
  }, [finished, minutes, remainingSeconds, recordStudySeconds]);

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell learn-page">
        <Link className="text-button learn-back-link" href="/journey">← {t.back}</Link>
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.learn} · HSK {s.level}</p>
          <h1>{displayTitle}</h1>
          <p className="muted">{t.keyboardHint}</p>
        </section>
        {syncError && <p className="notice error-notice" role="status">{syncError}</p>}
        {error && <p className="notice error-notice" role="alert">{error}</p>}
        {!words.length && !error ? <section className="panel empty-state"><h2>{t.empty}</h2><Link href="/journey">{t.journey}</Link></section>
          : lessonId && lessonLocked ? <section className="panel empty-state"><h2>{t.locked}</h2><Link href="/journey">{t.journey}</Link></section>
          : lessonId && !lesson ? <section className="panel empty-state"><h2>{t.noCourseWords}</h2><Link href="/journey">{t.journey}</Link></section>
          : !started ? (
            <section className="panel session-start">
              <BrandIcon className="session-icon" />
              <p className="eyebrow">HSK {s.level}</p>
              <h2>{lesson ? `${t.lesson} ${lesson.number}` : orderedSession.length ? `${Math.min(orderedSession.length, targetLimit)} ${sessionKind === "new" ? t.learnNewWordsTitle : sessionKind === "weak" ? t.weakWords : t.due}` : t.allCaughtUp}</h2>
              <p className="muted">{orderedSession.length ? t.sub : t.allCaughtUp}</p>
              {orderedSession.length > 0 ? <>
                {!fromDailyPlan && <>
                  <p className="eyebrow session-length-label">{t.sessionLength}</p>
                  <div className="session-lengths" role="group" aria-label={t.sessionLength}>
                    {SESSION_MINUTES.map(value => <button key={value} className={minutes === value ? "selected" : ""}
                      aria-pressed={minutes === value} onClick={() => setMinutes(value)}>{value} {t.minutes}</button>)}
                  </div>
                </>}
                <button className="btn on" onClick={start}>{t.startReview}</button>
              </> : <Link className="btn" href="/vocabulary">{t.vocabulary}</Link>}
            </section>
          ) : finished ? (
            <section className="panel session-results">
              <div className="success-orb" aria-hidden="true">✓</div>
              <p className="eyebrow">{timedOut && reviewed < planned ? t.timeFinished : t.sessionComplete}</p>
              <h2>{timedOut && reviewed < planned ? t.timeFinished : t.sessionComplete}</h2>
              <div className="result-stats">
                <div><strong>{reviewed}/{planned}</strong><span>{t.reviewed}</span></div>
                <div><strong>{accuracy}%</strong><span>{t.accuracy}</span></div>
                <div><strong>+{Math.max(0, s.xp - xpAtStart)}</strong><span>{t.xp}</span></div>
              </div>
              <div className="hero-actions">
                <button className="btn on" onClick={start}>{t.startReview}</button>
                {lesson && reviewed === planned && planned === lesson.wordIds.length && !timedOut
                  ? <Link className="btn on" href={`/quiz?lesson=${encodeURIComponent(lesson.id)}`}>{t.lessonCheck}</Link>
                  : null}
                <Link className="btn" href="/dashboard">{t.dashboard}</Link>
              </div>
            </section>
          ) : word ? (
            <section className="study-shell">
              <div className="study-progress">
                <span>{reviewed + 1} / {planned}</span>
                <div className="progress-track"><i style={{ width: `${reviewed / planned * 100}%` }} /></div>
                <span>{Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, "0")}</span>
              </div>
              <div className={`flashcard ${flip ? "is-flipped" : ""}`}>
                <div className="flashcard-top"><span>HSK {word.level}</span><button className="icon-button" aria-label={t.audio} onClick={() => speak(word.hanzi, word.audioUrl)}>▶</button></div>
                <p className="flashcard-hanzi" lang="zh">{word.hanzi}</p>
                {flip ? <div className="flashcard-answer">
                  <p className="detail-pinyin">{word.pinyin}</p><h2 lang={s.lang}>{word.tr[s.lang]}</h2>
                  {word.exampleZh && <p className="example-inline">{word.exampleZh}{word.examples?.[s.lang] ? ` · ${word.examples[s.lang]}` : ""}</p>}
                </div> : <p className="muted">{t.showAnswer}</p>}
              </div>
              {!flip ? <button className="btn on reveal-button" onClick={() => { setFlip(true); speak(word.hanzi, word.audioUrl); }}>{t.showAnswer}</button>
                : <div className="rating-row" role="group" aria-label={t.sessionComplete}>
                  {ratings.map((rating, index) => <button key={rating} className={`rating-button rating-${rating}`} onClick={() => rate(rating)}>
                    <span>{t[rating]}</span><kbd>{index + 1}</kbd>
                  </button>)}
                </div>}
            </section>
          ) : null}
      </main>
    </>
  );
}
