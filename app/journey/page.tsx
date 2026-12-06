"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import {
  assessmentUnlocked,
  buildCourse,
  isLessonComplete,
  lessonAvailability,
  nextRecommendedLesson,
} from "@/lib/course";
import { loadWords, Word } from "@/lib/words";

const LEVELS = [1, 2, 3, 4, 5, 6];

export default function Journey() {
  const { s, updateLearningSettings, ready, syncError } = useApp();
  const t = T[s.lang];
  const router = useRouter();
  const [wordsByLevel, setWordsByLevel] = useState<Record<number, Word[]>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all(LEVELS.map(async level => [level, await loadWords(level)] as const))
      .then(entries => { if (active) setWordsByLevel(Object.fromEntries(entries)); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, []);

  const words = wordsByLevel[s.level] ?? [];
  const course = useMemo(() => buildCourse(s.level, words), [s.level, words]);
  const recommendedLesson = useMemo(() => nextRecommendedLesson(course, s.lessonProgress), [course, s.lessonProgress]);
  const recommendedAssessment = course.find((unit, index) => {
    const unlocked = index === 0 || Boolean(s.lessonProgress[course[index - 1].assessmentId]);
    return assessmentUnlocked(unit, unlocked, s.lessonProgress) && !s.lessonProgress[unit.assessmentId];
  });
  const completedLessons = course.reduce((sum, unit) =>
    sum + unit.lessons.filter(lesson => isLessonComplete(s.lessonProgress[lesson.id])).length, 0);
  const totalLessons = course.reduce((sum, unit) => sum + unit.lessons.length, 0);
  const levelProgress = totalLessons ? Math.round(completedLessons / totalLessons * 100) : 0;

  const startLesson = (level: number, lessonId: string, count: number) => {
    if (level !== s.level) void updateLearningSettings(level, s.lang);
    router.push(`/learn?kind=new&count=${count}&minutes=5&lesson=${encodeURIComponent(lessonId)}`);
  };
  const startAssessment = (level: number, unitId: string, count: number) => {
    if (level !== s.level) void updateLearningSettings(level, s.lang);
    router.push(`/quiz?assessment=${encodeURIComponent(`${unitId}-assessment`)}&level=${level}&count=${count}`);
  };

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell journey-page">
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.journey}</p>
          <h1>{t.title}</h1>
          <p className="muted">{t.courseIntro}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        {recommendedLesson && <section className="panel recommended-panel">
          <div>
            <p className="eyebrow">{t.nextRecommended}</p>
            <h2>HSK {s.level} · {t.unit} {course.find(unit => unit.lessons.includes(recommendedLesson))?.number} · {t.lesson} {recommendedLesson.number}</h2>
            <p className="muted">{recommendedLesson.wordIds.length} {t.wordCount}</p>
          </div>
          <button className="btn on" onClick={() => startLesson(s.level, recommendedLesson.id, recommendedLesson.wordIds.length)}>
            {t.startLesson}
          </button>
        </section>}
        {!recommendedLesson && recommendedAssessment && <section className="panel recommended-panel">
          <div>
            <p className="eyebrow">{t.nextRecommended}</p>
            <h2>HSK {s.level} · {t.unit} {recommendedAssessment.number} · {t.unitAssessment}</h2>
            <p className="muted">{recommendedAssessment.wordIds.length} {t.wordCount}</p>
          </div>
          <button className="btn on" onClick={() => startAssessment(
            s.level,
            recommendedAssessment.id,
            Math.min(10, recommendedAssessment.wordIds.length),
          )}>{t.startAssessment}</button>
        </section>}

        <section className="level-path-list" aria-label={t.hskProgress}>
          {LEVELS.map(level => {
            const levelWords = wordsByLevel[level] ?? [];
            const levelCourse = level === s.level ? course : buildCourse(level, levelWords);
            const lessonDone = levelCourse.reduce((sum, unit) =>
              sum + unit.lessons.filter(lesson => isLessonComplete(s.lessonProgress[lesson.id])).length, 0);
            const lessons = levelCourse.reduce((sum, unit) => sum + unit.lessons.length, 0);
            const percent = lessons ? Math.round(lessonDone / lessons * 100) : 0;
            const available = levelWords.length > 0;
            return (
              <article className={`journey-card ${s.level === level ? "current" : ""} ${available ? "" : "muted-card"}`} key={level}>
                <div className="journey-level-mark">{String(level).padStart(2, "0")}</div>
                <div className="journey-card-content">
                  <div className="section-heading">
                    <div><p className="eyebrow">{available ? s.level === level ? t.continue : t.unlocked : t.unavailable}</p><h2>HSK {level}</h2></div>
                    <span className="level-count">{levelWords.length} {t.levelWords}</span>
                  </div>
                  {available ? <>
                    <div className="progress-track" role="progressbar" aria-label={`${t.lessonProgress.replace("{completed}", String(lessonDone)).replace("{total}", String(lessons))}`}
                      aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                      <i style={{ width: `${percent}%` }} />
                    </div>
                    <div className="journey-metrics">
                      <span>{t.lessonProgress.replace("{completed}", String(lessonDone)).replace("{total}", String(lessons))}</span>
                      <strong>{percent}%</strong>
                    </div>
                    {s.level !== level && <button className="btn level-switch-button"
                      onClick={() => void updateLearningSettings(level, s.lang)}>{t.level} · HSK {level}</button>}
                    {s.level === level && <div className="course-units">
                      {course.map((unit, unitIndex) => {
                        const unitUnlocked = unitIndex === 0 || Boolean(s.lessonProgress[course[unitIndex - 1].assessmentId]);
                        const unitDone = unit.lessons.filter(lesson => isLessonComplete(s.lessonProgress[lesson.id])).length;
                        const unitPercent = unit.lessons.length ? Math.round(unitDone / unit.lessons.length * 100) : 0;
                        const assessmentComplete = Boolean(s.lessonProgress[unit.assessmentId]);
                        const assessmentReady = assessmentUnlocked(unit, unitUnlocked, s.lessonProgress);
                        return <details className={`course-unit ${unitUnlocked ? "unit-unlocked" : "unit-locked"}`}
                          key={unit.id} open={unitIndex === 0}>
                          <summary>
                            <span className="unit-summary-copy">
                              <strong>{t.unit} {unit.number}</strong>
                              <small>{unitDone}/{unit.lessons.length} {t.lessons} · {unit.wordIds.length} {t.wordCount}</small>
                            </span>
                            <span className="unit-summary-status">{unitUnlocked ? `${unitPercent}%` : t.locked}</span>
                          </summary>
                          <div className="unit-progress-track" aria-hidden="true"><i style={{ width: `${unitPercent}%` }} /></div>
                          <ol className="lesson-list">
                            {unit.lessons.map((lesson, lessonIndex) => {
                              const status = lessonAvailability(unit, lessonIndex, unitUnlocked, s.lessonProgress);
                              return <li className={`lesson-row lesson-${status}`} key={lesson.id}>
                                <span className="lesson-number" aria-hidden="true">{isLessonComplete(s.lessonProgress[lesson.id]) ? "✓" : lesson.number}</span>
                                <div className="lesson-copy">
                                  <strong>{t.lesson} {lesson.number}</strong>
                                  <small>{lesson.wordIds.length} {t.wordCount}</small>
                                </div>
                                {status === "locked" ? <span className="pending-label">{t.locked}</span>
                                  : <button className={status === "complete" ? "btn" : "btn on"}
                                    onClick={() => startLesson(level, lesson.id, lesson.wordIds.length)}>
                                    {status === "complete" ? t.reviewLesson : t.startLesson}
                                  </button>}
                              </li>;
                            })}
                          </ol>
                          <div className="unit-assessment">
                            <div><strong>{t.unitAssessment}</strong><small>{unit.wordIds.length} {t.wordCount}</small></div>
                            {assessmentComplete ? <span className="step-complete">{t.stepComplete}</span>
                              : assessmentReady && unit.wordIds.length >= 4
                                ? <button className="btn on" onClick={() => startAssessment(level, unit.id, Math.min(10, unit.wordIds.length))}>{t.startAssessment}</button>
                                : !unitUnlocked ? <span className="pending-label">{t.locked}</span>
                                  : !assessmentReady ? <span className="pending-label">{t.locked}</span>
                                    : <span className="muted small-text">{t.assessmentUnavailable}</span>}
                            {assessmentComplete && <button className="btn" onClick={() => startAssessment(level, unit.id, Math.min(10, unit.wordIds.length))}>{t.reviewLesson}</button>}
                          </div>
                        </details>;
                      })}
                    </div>}
                  </> : <p className="muted">{t.unavailable}</p>}
                </div>
              </article>
            );
          })}
        </section>
        {!words.length && !error && <section className="panel empty-state"><h2>{t.noCourseWords}</h2></section>}
      </main>
    </>
  );
}
