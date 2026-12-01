"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { T } from "@/lib/i18n";
import { COURSE_MAP } from "@/data/course-map";
import type { Lang } from "@/lib/words";

const LEVELS = [1, 2, 3, 4, 5, 6];
const LANGUAGES = [["en", "English"], ["fr", "Français"], ["ar", "العربية"]] as const;

type Props = {
  level: number;
  lang: Lang;
  availableWords: Record<number, number>;
  onBegin: (level: number, lang: Lang) => Promise<void>;
};

export default function Onboarding({ level, lang, availableWords, onBegin }: Props) {
  const router = useRouter();
  const [selectedLevel, setSelectedLevel] = useState(level);
  const [selectedLang, setSelectedLang] = useState<Lang>(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = T[selectedLang];
  const firstLessonId = `hsk-${selectedLevel}-v${COURSE_MAP.version}-unit-1-lesson-1`;

  const begin = async () => {
    setBusy(true);
    setError("");
    try {
      await onBegin(selectedLevel, selectedLang);
      router.push(`/learn?kind=new&count=10&minutes=5&lesson=${encodeURIComponent(firstLessonId)}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  };

  return (
    <main className="page-shell onboarding-page">
      <section className="panel onboarding-panel" aria-labelledby="onboarding-title">
        <p className="eyebrow">{t.onboardingEyebrow}</p>
        <h1 id="onboarding-title">{t.onboardingTitle}</h1>
        <p className="muted">{t.onboardingIntro}</p>

        <fieldset className="onboarding-choice">
          <legend>{t.chooseStartingLevel}</legend>
          <p className="muted small-text">{t.knowLevel}</p>
          <div className="level-select">
            {LEVELS.map(item => {
              const count = availableWords[item] ?? 0;
              return <button key={item} type="button" className={selectedLevel === item ? "level-chip selected" : "level-chip"}
                disabled={!count} aria-pressed={selectedLevel === item}
                onClick={() => setSelectedLevel(item)}>
                HSK {item}{!count ? ` · ${t.unavailable}` : ""}
              </button>;
            })}
          </div>
          <button type="button" className="text-button onboarding-beginner"
            disabled={!availableWords[1]} onClick={() => setSelectedLevel(1)}>
            {t.newToChinese} · {t.beginnerStartingPoint}
          </button>
        </fieldset>

        <fieldset className="onboarding-choice">
          <legend>{t.lang}</legend>
          <div className="language-switch" role="group" aria-label={t.lang}>
            {LANGUAGES.map(([key, name]) => <button key={key} type="button"
              className={selectedLang === key ? "selected" : ""} aria-pressed={selectedLang === key}
              onClick={() => setSelectedLang(key)}>{name}</button>)}
          </div>
        </fieldset>

        <div className="onboarding-explainer">
          <p>{t.onboardingJourney}</p>
          <ol aria-label={t.journey}>
            <li>{t.onboardingLearnStep}</li>
            <li>{t.onboardingPracticeStep}</li>
            <li>{t.onboardingReviewStep}</li>
          </ol>
        </div>

        <button className="btn on onboarding-start" type="button" disabled={busy || !availableWords[selectedLevel]}
          onClick={() => void begin()}>
          {busy ? t.preparingLesson : t.startFirstLesson}
        </button>
        {error && <p className="notice error-notice" role="alert">{error}</p>}
      </section>
    </main>
  );
}
