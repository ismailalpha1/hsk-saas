"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { QuizMode, useApp } from "@/lib/store";
import { assessmentUnlocked, buildCourse, lessonAvailability, lessonPassed } from "@/lib/course";
import { loadWords, speak, Word } from "@/lib/words";
import { canAutoStartQuiz, distinctQuizOptions, pinyinDistractors, sentenceTokens } from "@/lib/quiz";
import sentencePractice from "@/data/sentence-practice.json";

type Question = {
  word: Word;
  options: Word[];
  pinyinOptions: string[];
  tiles: string[];
  target: string[];
  punctuation: string;
  sentence: string;
  prompt: string;
};
type DailyStep = "listening" | "challenge";
const MODES: QuizMode[] = ["meaning", "pinyin", "listening", "sentence"];
const MODE_DETAILS: Record<QuizMode, "meaningInstructions" | "pinyinInstructions" | "listeningInstructions" | "sentenceInstructions"> = {
  meaning: "meaningInstructions",
  pinyin: "pinyinInstructions",
  listening: "listeningInstructions",
  sentence: "sentenceInstructions",
};
const LANGUAGES = [["en", "English"], ["ar", "العربية"], ["fr", "Français"]] as const;
const STARTER_SENTENCE = "我今天去学校。";
const shuffle = <A,>(items: A[]) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

function makeQuestion(word: Word, words: Word[], mode: QuizMode, sentence = "", prompt = ""): Question {
  const options = mode === "meaning" || mode === "listening"
    ? shuffle(distinctQuizOptions(word, shuffle(words), mode))
    : [];
  const pinyinOptions = mode === "pinyin"
    ? shuffle([word.pinyin, ...pinyinDistractors(word.pinyin, words.map(item => item.pinyin))])
    : [];
  const tokenized = mode === "sentence" ? sentenceTokens(sentence, words.map(item => item.hanzi)) : { tokens: [], punctuation: "" };
  return {
    word, options, pinyinOptions, target: tokenized.tokens, tiles: shuffle(tokenized.tokens),
    punctuation: tokenized.punctuation, sentence, prompt,
  };
}

function makeQuestions(
  words: Word[],
  mode: QuizMode,
  lang: "en" | "ar" | "fr",
  useStarterSentence: boolean,
  level: number,
  limit = 10,
): Question[] {
  if (mode === "sentence") {
    const examples = words.filter(word => word.exampleZh && word.examples?.[lang]);
    const bankQuestions = sentencePractice
      .filter(prompt => prompt.level === level)
      .flatMap(prompt => {
        const word = words.find(item => item.hanzi === prompt.anchor);
        return word ? [makeQuestion(word, words, mode, prompt.sentence, prompt.translations[lang])] : [];
      });
    const exampleQuestions = examples.map(word => makeQuestion(
        word, words, mode, word.exampleZh ?? "", word.examples?.[lang] ?? "",
    ));
    const availableQuestions = [...bankQuestions, ...exampleQuestions];
    if (availableQuestions.length) return shuffle(availableQuestions).slice(0, limit);
    if (useStarterSentence) {
      const school = words.find(word => word.hanzi === "学校");
      return school ? [makeQuestion(school, words, mode, STARTER_SENTENCE)] : [];
    }
    return [];
  }
  return shuffle(words).slice(0, limit).map(word => makeQuestion(word, words, mode));
}

export default function Quiz() {
  const { s, ready, answer, completeLesson, recordQuiz, syncError } = useApp();
  const t = T[s.lang];
  const [words, setWords] = useState<Word[]>([]);
  const [mode, setMode] = useState<QuizMode | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [selectedTiles, setSelectedTiles] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [answerCorrect, setAnswerCorrect] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [meaningLanguage, setMeaningLanguage] = useState<"en" | "ar" | "fr">(s.lang);
  const [dailyStep, setDailyStep] = useState<DailyStep | null>(null);
  const [questionLimit, setQuestionLimit] = useState(10);
  const [autoStart, setAutoStart] = useState<{ mode: QuizMode; count: number; step: DailyStep | null; challengeId: string | null } | null>(null);
  const [autoStartReady, setAutoStartReady] = useState(false);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [courseLessonId, setCourseLessonId] = useState<string | null>(null);
  const [xpAtQuizStart, setXpAtQuizStart] = useState(s.xp);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const recorded = useRef(false);
  const assessmentRecorded = useRef(false);

  useEffect(() => {
    let active = true;
    setError("");
    loadWords(s.level).then(result => { if (active) setWords(result); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [s.level]);

  const question = questions[index];
  const sentenceWords = useMemo(() => words.filter(word => word.exampleZh && word.examples?.[s.lang]), [words, s.lang]);
  const starterTerms = ["我", "今天", "去", "学校"];
  const useStarterSentence = s.level === 1 && starterTerms.every(term => words.some(word => word.hanzi === term));

  useEffect(() => { setMeaningLanguage(s.lang); }, [s.lang]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("mode");
    const step = params.get("daily");
    const challenge = params.get("challenge");
    const assessment = params.get("assessment");
    const lesson = params.get("lesson");
    const assessmentCount = Number(params.get("count"));
    const mode = MODES.find(item => item === requestedMode);
    const count = Number(params.get("count"));
    if (lesson) {
      setCourseLessonId(lesson);
      setAutoStart({
        mode: "meaning",
        count: 10,
        step: null,
        challengeId: null,
      });
    } else if (assessment) {
      setAssessmentId(assessment);
      setAutoStart({
        mode: "meaning",
        count: Number.isInteger(assessmentCount) && assessmentCount > 0 ? Math.min(assessmentCount, 10) : 10,
        step: null,
        challengeId: null,
      });
    } else if (challenge && (mode === "meaning" || mode === "pinyin")) {
      setAutoStart({
        mode,
        count: Number.isInteger(count) && count > 0 ? Math.min(count, 20) : 20,
        step: null,
        challengeId: challenge,
      });
    } else if (mode && (step === "listening" || step === "challenge")) {
      const stepMatchesMode = step === "listening" ? mode === "listening" : mode === "meaning";
      if (stepMatchesMode) {
        setAutoStart({
          mode,
          count: Number.isInteger(count) && count > 0 ? Math.min(count, 10) : 3,
          step,
          challengeId: null,
        });
      }
    }
    setAutoStartReady(true);
  }, []);

  useEffect(() => {
    if (mode === "listening" && question) speak(question.word.hanzi, question.word.audioUrl);
  }, [mode, index, question]);

  useEffect(() => {
    if (complete && mode && !recorded.current) {
      recorded.current = true;
      recordQuiz(mode, score, questions.length, dailyStep ?? undefined, challengeId);
    }
  }, [complete, mode, score, questions.length, recordQuiz, dailyStep, challengeId]);

  useEffect(() => {
    if (!complete || !assessmentId || courseLessonId || assessmentRecorded.current) return;
    assessmentRecorded.current = true;
    completeLesson(assessmentId, { score, total: questions.length });
  }, [assessmentId, complete, completeLesson, courseLessonId, questions.length, score]);

  useEffect(() => {
    if (!complete || !courseLessonId || !lessonPassed(score, questions.length) || assessmentRecorded.current) return;
    assessmentRecorded.current = true;
    completeLesson(courseLessonId, { score, total: questions.length });
  }, [complete, completeLesson, courseLessonId, questions.length, score]);

  const start = useCallback((selectedMode: QuizMode, count = 10, step: DailyStep | null = null, friendChallengeId: string | null = null) => {
    const questionCount = Math.max(1, Math.min(count, friendChallengeId ? 20 : 10));
    const course = assessmentId || courseLessonId ? buildCourse(s.level, words) : [];
    const assessmentIndex = course.findIndex(unit => unit.assessmentId === assessmentId);
    const assessmentUnit = assessmentIndex >= 0 ? course[assessmentIndex] : undefined;
    const unitUnlocked = assessmentIndex === 0
      || (assessmentIndex > 0 && Boolean(s.lessonProgress[course[assessmentIndex - 1].assessmentId]));
    if (assessmentId && (!assessmentUnit || !assessmentUnlocked(assessmentUnit, unitUnlocked, s.lessonProgress))) {
      setError(t.locked);
      return;
    }
    const lessonEntry = course.flatMap((unit, unitIndex) => unit.lessons.map((lesson, lessonIndex) => ({
      lesson, unit, unitIndex, lessonIndex,
    }))).find(entry => entry.lesson.id === courseLessonId);
    if (courseLessonId) {
      if (!lessonEntry) {
        setError(t.locked);
        return;
      }
      const lessonUnitUnlocked = lessonEntry.unitIndex === 0
        || Boolean(s.lessonProgress[course[lessonEntry.unitIndex - 1].assessmentId]);
      if (lessonAvailability(lessonEntry.unit, lessonEntry.lessonIndex, lessonUnitUnlocked, s.lessonProgress) === "locked") {
        setError(t.locked);
        return;
      }
    }
    const questionWords = lessonEntry
      ? words.filter(word => lessonEntry.lesson.wordIds.includes(word.id))
      : assessmentUnit
        ? words.filter(word => assessmentUnit.wordIds.includes(word.id))
        : words;
    const nextQuestions = makeQuestions(questionWords, selectedMode, s.lang, useStarterSentence, s.level, questionCount)
      .slice(0, questionCount);
    if (nextQuestions.length < 1) return;
    setMode(selectedMode);
    setQuestions(nextQuestions);
    setQuestionLimit(questionCount);
    setDailyStep(step);
    setChallengeId(friendChallengeId);
    setIndex(0);
    setPicked(null);
    setSelectedTiles([]);
    setSubmitted(false);
    setAnswerCorrect(null);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setXpAtQuizStart(s.xp);
    setComplete(false);
    recorded.current = false;
    assessmentRecorded.current = false;
  }, [assessmentId, courseLessonId, words, s.level, s.lang, s.xp, s.lessonProgress, useStarterSentence, t.locked]);

  useEffect(() => {
    if (!autoStart) return;
    if (!canAutoStartQuiz({
      storeReady: ready,
      routeReady: autoStartReady,
      wordsLoaded: words.length > 0,
      hasRequest: true,
    })) return;
    start(autoStart.mode, autoStart.count, autoStart.step, autoStart.challengeId);
    setAutoStart(null);
  }, [autoStart, autoStartReady, ready, start, words]);

  const submit = () => {
    if (!question || submitted) return;
    let correct: boolean;
    if (mode === "sentence") {
      const assembled = selectedTiles.map(tileIndex => question.tiles[tileIndex]).join("") + question.punctuation;
      correct = assembled === question.sentence;
    } else if (mode === "pinyin") {
      correct = picked !== null && question.pinyinOptions[picked] === question.word.pinyin;
    } else {
      correct = picked !== null && question.options[picked]?.id === question.word.id;
    }
    setSubmitted(true);
    setAnswerCorrect(correct);
    if (correct) {
      setScore(value => value + 1);
      setCombo(value => {
        const next = value + 1;
        setBestCombo(best => Math.max(best, next));
        return next;
      });
    } else {
      setCombo(0);
    }
    answer(question.word.id, correct, "quiz");
  };

  const advance = () => {
    if (index + 1 >= questions.length) {
      setComplete(true);
      return;
    }
    setIndex(value => value + 1);
    setPicked(null);
    setSelectedTiles([]);
    setSubmitted(false);
    setAnswerCorrect(null);
  };

  const toggleTile = (tileIndex: number) => {
    if (submitted) return;
    setSelectedTiles(current => current.includes(tileIndex)
      ? current.filter(index => index !== tileIndex)
      : [...current, tileIndex]);
  };
  const tryAnotherSentence = () => {
    if (!question) return;
    if (index + 1 < questions.length) {
      advance();
      return;
    }
    const seenSentences = new Set(questions.map(item => item.sentence));
    const pool = makeQuestions(words, "sentence", s.lang, useStarterSentence, s.level, words.length + 10);
    const nextQuestion = shuffle(pool.filter(item => !seenSentences.has(item.sentence)))[0]
      ?? shuffle(pool.filter(item => item.sentence !== question.sentence))[0];
    if (!nextQuestion) {
      setComplete(true);
      return;
    }
    setQuestions(current => [...current, nextQuestion]);
    setQuestionLimit(value => value + 1);
    setIndex(value => value + 1);
    setPicked(null);
    setSelectedTiles([]);
    setSubmitted(false);
    setAnswerCorrect(null);
  };
  const choices = question && mode === "pinyin" ? question.pinyinOptions
    : question?.options.map(option => mode === "listening" ? option.hanzi : option.tr[meaningLanguage]) ?? [];
  const hasStarterSentence = useStarterSentence || sentenceWords.length > 0
    || sentencePractice.some(prompt => prompt.level === s.level && words.some(word => word.hanzi === prompt.anchor));
  const lessonPassedAttempt = courseLessonId ? lessonPassed(score, questions.length) : false;
  const courseLessons = buildCourse(s.level, words).flatMap((unit, unitIndex) => unit.lessons.map((lesson, lessonIndex) => ({
    lesson, unitIndex, lessonIndex, unit,
  })));
  const currentLessonEntry = courseLessons.find(entry => entry.lesson.id === courseLessonId);
  const nextLesson = currentLessonEntry
    ? currentLessonEntry.unit.lessons[currentLessonEntry.lessonIndex + 1]
    : undefined;

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell quiz-page">
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.quiz} · HSK {s.level}</p>
          <h1>{courseLessonId ? t.lessonCheck : assessmentId ? t.unitAssessment : t.selectMode}</h1>
          <p className="muted">{t.sub}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}
        {!words.length && !error ? <section className="panel empty-state"><h2>{t.empty}</h2><Link href="/journey">{t.journey}</Link></section>
          : complete ? (
            <section className="panel session-results">
              <div className="success-orb" aria-hidden="true">✓</div>
              <p className="eyebrow">{t.result}</p>
              <h2>{t.score}: {score}/{questions.length}</h2>
              <div className="result-stats">
                <div><strong>{questions.length ? Math.round(score / questions.length * 100) : 0}%</strong><span>{t.accuracy}</span></div>
                <div><strong>{questions.length}</strong><span>{t.question}</span></div>
                <div><strong>+{Math.max(0, s.xp - xpAtQuizStart)}</strong><span>{t.xp}</span></div>
                <div><strong>{bestCombo}</strong><span>{t.combo}</span></div>
              </div>
              {challengeId && <p className="notice challenge-result-note">{t.challengeResultSent}</p>}
              {courseLessonId && <p className={lessonPassedAttempt ? "feedback-success" : "feedback-error"} role="status">
                {lessonPassedAttempt ? t.lessonPassed : t.lessonNeedsRetry}
              </p>}
              <div className="hero-actions">
                {!challengeId && courseLessonId && !lessonPassedAttempt
                  ? <button className="btn on" onClick={() => start("meaning", questionLimit)}>{t.retryLesson}</button>
                  : !challengeId && !courseLessonId
                    ? <button className="btn on" onClick={() => mode && start(mode, questionLimit, dailyStep)}>{t.retry}</button>
                    : null}
                {courseLessonId && lessonPassedAttempt && nextLesson
                  ? <Link className="btn on" href={`/learn?lesson=${encodeURIComponent(nextLesson.id)}`}>{t.nextLesson}</Link>
                  : null}
                {assessmentId || courseLessonId
                  ? <Link className="btn" href="/journey">{t.journey}</Link>
                  : !courseLessonId && <button className="btn" onClick={() => setMode(null)}>{t.selectMode}</button>}
                {challengeId && <Link className="btn" href="/social">{t.friends}</Link>}
              </div>
            </section>
          ) : !mode && (assessmentId || courseLessonId) ? (
            <section className="panel empty-state">
              <p className="notice" role="status">{error || t.locked}</p>
              <Link className="btn" href="/journey">{t.journey}</Link>
            </section>
          ) : !mode ? (
            <div className="mode-grid">
              {MODES.map(item => {
                const disabled = item === "sentence" ? !hasStarterSentence : words.length < 4;
                return <button className={`mode-card ${disabled ? "mode-disabled" : ""}`} key={item} disabled={disabled}
                  onClick={() => start(item)}>
                  <span className="mode-icon">{item === "meaning" ? "文" : item === "pinyin" ? "拼" : item === "listening" ? "♫" : "↕"}</span>
                  <strong>{t[item]}</strong>
                  <small>{item === "sentence" && disabled ? t.sentenceUnavailable : t[MODE_DETAILS[item]]}</small>
                  {!disabled && <span className="mode-arrow" aria-hidden="true">→</span>}
                </button>;
              })}
            </div>
          ) : question ? (
            <section className="quiz-session">
              <div className="quiz-session-top">
                {assessmentId || courseLessonId
                  ? <Link className="text-button" href="/journey">← {t.journey}</Link>
                  : <button className="text-button" onClick={() => setMode(null)}>← {t.selectMode}</button>}
                <span>{t.question} {index + 1} / {questions.length}</span>
              </div>
              <div className="progress-track"><i style={{ width: `${index / questions.length * 100}%` }} /></div>
              <article className="panel question-panel">
                <p className="eyebrow">{t[mode]}</p>
                <p className="mode-instructions">{t[MODE_DETAILS[mode]]}</p>
                {mode === "meaning" && <label className="quiz-language-select">
                  <span>{t.meaningLanguage}</span>
                  <select value={meaningLanguage} onChange={event => setMeaningLanguage(event.target.value as "en" | "ar" | "fr")}>
                    {LANGUAGES.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
                  </select>
                </label>}
                {combo > 1 && <span className="combo-counter">🔥 {combo} · {t.combo}</span>}
                {mode === "listening" ? <button className="audio-prompt" onClick={() => speak(question.word.hanzi, question.word.audioUrl)} aria-label={t.listenAgain}>♫ <span>{t.listenAgain}</span></button>
                  : mode === "sentence" ? <>
                    <p className="sentence-prompt">{question.prompt || t.sentenceInstructions}</p>
                  </> : <p className="quiz-hanzi" lang="zh">{question.word.hanzi}</p>}

                {mode !== "sentence" ? <div className="answer-options" role="group" aria-label={t.selectMode}>
                  {choices.map((choice, choiceIndex) => {
                    const isCorrect = mode === "pinyin" ? choice === question.word.pinyin
                      : question.options[choiceIndex]?.id === question.word.id;
                    return <button key={`${choice}-${choiceIndex}`} aria-pressed={picked === choiceIndex}
                      className={`${picked === choiceIndex ? "option-picked" : ""} ${submitted && isCorrect ? "option-correct" : ""} ${submitted && picked === choiceIndex && !answerCorrect ? "option-incorrect" : ""}`}
                      onClick={() => !submitted && setPicked(choiceIndex)} disabled={submitted}>{choice}</button>;
                  })}
                </div> : <div className="sentence-builder">
                  <div className="sentence-answer" aria-label={t.sentence}>
                    {selectedTiles.map(tileIndex => <button key={tileIndex} disabled={submitted} onClick={() => toggleTile(tileIndex)}>{question.tiles[tileIndex]}</button>)}
                    {!selectedTiles.length && <span className="muted">{t.sentenceInstructions}</span>}
                    {question.punctuation && <span className="sentence-punctuation">{question.punctuation}</span>}
                  </div>
                  <div className="sentence-tiles">
                    {question.tiles.map((tile, tileIndex) => <button key={`${tile}-${tileIndex}`} disabled={submitted || selectedTiles.includes(tileIndex)}
                      onClick={() => toggleTile(tileIndex)}>{tile}</button>)}
                  </div>
                </div>}
                {submitted && <p className={answerCorrect ? "feedback-success" : "feedback-error"} role="status">
                  {answerCorrect ? t.correct : `${t.incorrect} · ${mode === "sentence" ? question.sentence : mode === "pinyin" ? question.word.pinyin : `${question.word.hanzi} — ${question.word.tr[meaningLanguage]}`}`}
                </p>}
                <div className="question-actions">
                  {!submitted ? <button className="btn on" disabled={mode === "sentence" ? selectedTiles.length === 0 : picked === null} onClick={submit}>{t.submit}</button>
                    : <button className="btn on" onClick={mode === "sentence" && !answerCorrect ? tryAnotherSentence : advance}>
                      {mode === "sentence" && !answerCorrect ? t.tryAnotherSentence : index + 1 === questions.length ? t.finish : t.next}
                    </button>}
                </div>
              </article>
              <p className="score-line">{t.score}: {score}</p>
            </section>
          ) : <p className="notice">{t.need}</p>}
      </main>
    </>
  );
}
