"use client";

import { useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { speak } from "@/lib/words";
import { assessSpeakingAttempt, buildSpeakingExercises } from "@/lib/speaking";
import type { SpeakingDialogue } from "@/lib/speaking";
import { getBrowserSpeechRecognition } from "@/lib/speech-recognition";
import type { BrowserSpeechRecognition } from "@/lib/speech-recognition";
import dialogueData from "@/data/practical-dialogues.json";

const exercises = buildSpeakingExercises(dialogueData as SpeakingDialogue[]);

export default function SpeakingPage() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [consentGiven, setConsentGiven] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [assessment, setAssessment] = useState<ReturnType<typeof assessSpeakingAttempt> | null>(null);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const rulesDialogRef = useRef<HTMLDialogElement | null>(null);
  const listeningRef = useRef(false);
  const exercise = exercises[exerciseIndex];
  const isComplete = completedIds.includes(exercise.id);

  useEffect(() => () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.abort();
  }, []);

  useEffect(() => {
    const dialog = rulesDialogRef.current;
    if (!dialog) return;
    if (rulesOpen && !dialog.open) dialog.showModal();
    if (!rulesOpen && dialog.open) dialog.close();
  }, [rulesOpen]);

  if (!ready) return <LoadingScreen />;

  const resetAttempt = () => {
    setTranscript("");
    setErrorMessage("");
    setAssessment(null);
  };

  const startSpeaking = () => {
    if (!consentGiven) {
      setErrorMessage(t.speakingConsentRequired);
      return;
    }
    if (!window.isSecureContext) {
      setErrorMessage(t.speakingSecureContext);
      return;
    }
    const Recognition = getBrowserSpeechRecognition();
    if (!Recognition) {
      setErrorMessage(t.speakingUnsupported);
      return;
    }

    resetAttempt();
    const recognition = new Recognition();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognitionRef.current = recognition;
    listeningRef.current = true;
    setListening(true);
    recognition.onresult = event => {
      if (!listeningRef.current) return;
      const recognizedText = event.results[0]?.[0]?.transcript.trim() ?? "";
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
      if (!recognizedText) {
        setErrorMessage(t.speakingNoSpeech);
        return;
      }
      setTranscript(recognizedText);
      const result = assessSpeakingAttempt(exercise.hanzi, recognizedText, exercise.vocabulary);
      setAssessment(result);
      if (result.matches) {
        setCompletedIds(ids => ids.includes(exercise.id) ? ids : [...ids, exercise.id]);
      }
    };
    recognition.onerror = event => {
      if (!listeningRef.current) return;
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
      setErrorMessage(getRecognitionErrorMessage(event.error, t));
    };
    recognition.onend = () => {
      if (!listeningRef.current) return;
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
      setErrorMessage(t.speakingNoSpeech);
    };

    try {
      recognition.start();
    } catch (error) {
      listeningRef.current = false;
      setListening(false);
      recognitionRef.current = null;
      console.error("Could not start browser speech recognition.", error);
      setErrorMessage(t.speakingStartFailed);
    }
  };

  const stopSpeaking = () => {
    listeningRef.current = false;
    setListening(false);
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.abort();
  };

  const selectExercise = (index: number) => {
    stopSpeaking();
    setExerciseIndex(index);
    setAnswerRevealed(false);
    resetAttempt();
  };

  const resultMessage = assessment?.matches
    ? t.speakingTranscriptMatched
    : assessment && assessment.missingVocabulary.length > 0
      ? `${t.speakingMissingWords} ${assessment.missingVocabulary.join("、")}`
      : assessment ? t.speakingWordOrder : "";

  return (
    <>
      <Header s={s} />
      <main className="page-shell speaking-page">
        <header className="page-intro compact-intro">
          <p className="eyebrow">{t.speaking}</p>
          <h1>{t.speakingTitle}</h1>
          <p className="muted">{t.speakingIntro}</p>
        </header>

        <section className="panel speaking-privacy" aria-labelledby="speaking-privacy-title">
          <p>{t.speakingRulesSummary}</p>
          <button type="button" className="text-button speaking-rules-link"
            onClick={() => setRulesOpen(true)}>{t.speakingOpenRules}</button>
        </section>

        <dialog ref={rulesDialogRef} className="speaking-rules-dialog"
          aria-labelledby="speaking-rules-title"
          onCancel={() => setRulesOpen(false)}
          onClose={() => setRulesOpen(false)}
          onClick={event => {
            if (event.target === event.currentTarget) setRulesOpen(false);
          }}>
          <div className="speaking-rules-content">
            <header className="speaking-rules-header">
              <h2 id="speaking-rules-title">{t.speakingPrivacyTitle}</h2>
              <button type="button" className="text-button" onClick={() => setRulesOpen(false)}>
                {t.speakingCloseRules}
              </button>
            </header>
            <p>{t.speakingPrivacy}</p>
            <p>{t.speakingProgressPrivacy}</p>
            <p className="muted">{t.speakingToneLimit}</p>
            <label className="speaking-consent">
              <input type="checkbox" checked={consentGiven}
                onChange={event => {
                  setConsentGiven(event.target.checked);
                  setErrorMessage("");
                }} />
              <span>{t.speakingConsent}</span>
            </label>
          </div>
        </dialog>

        <section className="panel speaking-exercise" aria-labelledby="speaking-exercise-title">
          <div className="speaking-progress">
            <span>{t.speakingProgress
              .replace("{completed}", String(completedIds.length))
              .replace("{total}", String(exercises.length))}</span>
            <span>HSK {exercise.level} · {exerciseIndex + 1}/{exercises.length}</span>
          </div>
          <div className="speaking-progress-track" role="progressbar"
            aria-label={t.speakingProgressLabel}
            aria-valuemin={0} aria-valuemax={exercises.length} aria-valuenow={completedIds.length}>
            <span style={{ width: `${(completedIds.length / exercises.length) * 100}%` }} />
          </div>

          <p className="eyebrow">{exercise.title[s.lang]} · {exercise.situation[s.lang]}</p>
          <h2 id="speaking-exercise-title">{t.speakingPrompt}</h2>
          <p className="speaking-prompt-hint">{t.speakingPromptHint}</p>
          <p className="speaking-translation" lang={s.lang} dir={s.lang === "ar" ? "rtl" : "ltr"}>
            {exercise.translations[s.lang]}
          </p>
          <div className="speaking-actions">
            <button type="button" className="icon-button" onClick={() => speak(exercise.hanzi)}
              aria-label={t.speakingPlayModel}>{t.speakingPlayModel}</button>
            <button type="button" className="text-button"
              onClick={() => setAnswerRevealed(value => !value)}>
              {answerRevealed ? t.speakingHideModel : t.speakingShowModel}
            </button>
          </div>
          {answerRevealed && <div className="speaking-model-answer">
            <p lang="zh" dir="ltr">{exercise.hanzi}</p>
            <p lang="zh-Latn" dir="ltr">{exercise.pinyin}</p>
          </div>}
          {exercise.vocabulary.length > 0 && <p className="speaking-vocabulary">
            <strong>{t.speakingKeyWords}</strong> <span lang="zh" dir="ltr">{exercise.vocabulary.join(" · ")}</span>
          </p>}

          <div className="speaking-actions">
            {!listening ? (
              <button type="button" className="btn on" onClick={startSpeaking}
                disabled={!consentGiven}>
                <svg className="speaking-mic-icon" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true">
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" />
                </svg>
                {assessment && !assessment.matches ? t.speakingTryAgain : t.speakingStart}
              </button>
            ) : (
              <button type="button" className="btn" onClick={stopSpeaking}>
                {t.speakingStop}
              </button>
            )}
            {errorMessage && !listening && <button type="button" className="text-button"
              onClick={startSpeaking}>{t.speakingTryAgain}</button>}
          </div>

          <p className="speaking-status" aria-live="polite">
            {listening ? t.speakingListening : ""}
          </p>
          {errorMessage && <p className="feedback-error" role="alert">{errorMessage}</p>}
          {transcript && <div className="speaking-transcript">
            <strong>{t.speakingTranscript}</strong>
            <p lang="zh" dir="ltr">{transcript}</p>
          </div>}
          {resultMessage && <p className={`speaking-result ${assessment?.matches ? "is-success" : "is-retry"}`}
            role="status">{resultMessage}</p>}
          {assessment && <p className="muted small-text">{t.speakingRetryHint}</p>}

          <div className="speaking-navigation">
            <button type="button" className="text-button" disabled={exerciseIndex === 0 || listening}
              onClick={() => selectExercise(exerciseIndex - 1)}>{t.previous}</button>
            {isComplete
              ? exerciseIndex < exercises.length - 1
                ? <button type="button" className="btn on" onClick={() => selectExercise(exerciseIndex + 1)}>
                  {t.speakingNext}
                </button>
                : <strong role="status">{t.speakingAllComplete.replace("{total}", String(exercises.length))}</strong>
              : exerciseIndex < exercises.length - 1 && <button type="button" className="text-button"
                disabled={listening} onClick={() => selectExercise(exerciseIndex + 1)}>{t.next}</button>}
          </div>
        </section>
      </main>
    </>
  );
}

function getRecognitionErrorMessage(error: string, t: typeof T["en"]) {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return t.speakingDenied;
    case "network":
      return t.speakingNetworkError;
    case "no-speech":
      return t.speakingNoSpeech;
    case "audio-capture":
      return t.speakingNoMicrophone;
    default:
      return t.speakingRecognitionFailed;
  }
}
