"use client";

import { useState } from "react";
import Header from "@/components/Header";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Lang } from "@/lib/words";
import dialogueData from "@/data/practical-dialogues.json";

type Translation = Record<Lang, string>;
type Dialogue = {
  id: string;
  level: number;
  title: Translation;
  situation: Translation;
  context: Translation;
  speakers: Record<string, (Translation & { zh: string }) | undefined>;
  lines: {
    speaker: string;
    zh: string;
    pinyin: string;
    translations: Translation;
  }[];
  keyVocabulary: {
    hanzi: string;
    pinyin: string;
    translations: Translation;
  }[];
  comprehension: {
    question: Translation;
    choices: { translations: Translation; correct: boolean }[];
  };
  sentenceBuilder: {
    instruction: Translation;
    tokens: string[];
    answerZh: string;
    pinyin: string;
    translations: Translation;
  };
};

const dialogues = dialogueData as Dialogue[];
const LEVEL_FILTERS = [1, 2, 3];

export default function DialoguesPage() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const [level, setLevel] = useState<number | null>(null);
  const filteredDialogues = level === null
    ? dialogues
    : dialogues.filter(dialogue => dialogue.level === level);

  if (!ready) {
    return (
      <main className="page-shell">
        <header className="page-intro compact-intro">
          <p className="eyebrow">Free Chinese learning resource</p>
          <h1>{t.dialoguesTitle}</h1>
          <p className="muted">
            Explore 15 HSK 1–3 conversations with pinyin, translations, key vocabulary, comprehension questions,
            and sentence-building practice.
          </p>
        </header>
        <div className="dialogue-list">
          {dialogues.map(dialogue => (
            <article className="panel dialogue-card" key={dialogue.id}>
              <header className="dialogue-summary">
                <span className="dialogue-title-copy">
                  <span className="eyebrow">HSK {dialogue.level}</span>
                  <h2>{dialogue.title.en}</h2>
                  <small>{dialogue.situation.en}</small>
                </span>
              </header>
              <div className="dialogue-content">
                <p className="muted dialogue-context">{dialogue.context.en}</p>
                <section className="dialogue-transcript" aria-label={dialogue.situation.en}>
                  {dialogue.lines.map((line, index) => (
                    <article className="dialogue-line" key={`${dialogue.id}-${index}`}>
                      <div className="dialogue-line-copy">
                        <p className="dialogue-hanzi" lang="zh" dir="ltr">{line.zh}</p>
                        <p className="dialogue-pinyin" lang="zh-Latn" dir="ltr">{line.pinyin}</p>
                        <p className="dialogue-translation" lang="en" dir="ltr">{line.translations.en}</p>
                      </div>
                    </article>
                  ))}
                </section>
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  }

  return (
    <>
      <Header s={s} />
      <main className="page-shell">
        <header className="page-intro compact-intro">
          <p className="eyebrow">{t.dialogues}</p>
          <h1>{t.dialoguesTitle}</h1>
          <p className="muted">{t.dialoguesIntro}</p>
        </header>

        <div className="dialogue-level-filter" role="group" aria-label={t.level}>
          <button type="button" aria-pressed={level === null}
            className={level === null ? "selected" : ""} onClick={() => setLevel(null)}>
            {t.allLevels}
          </button>
          {LEVEL_FILTERS.map(item => <button key={item} type="button"
            aria-pressed={level === item} className={level === item ? "selected" : ""}
            onClick={() => setLevel(item)}>HSK {item}</button>)}
        </div>

        {filteredDialogues.length ? (
          <div className="dialogue-list">
            {filteredDialogues.map((dialogue, index) => (
              <DialogueCard key={dialogue.id} dialogue={dialogue} lang={s.lang} t={t} open={index === 0} />
            ))}
          </div>
        ) : <p className="panel empty-state">{t.noDialogues}</p>}
      </main>
    </>
  );
}

function DialogueCard({
  dialogue,
  lang,
  t,
  open,
}: {
  dialogue: Dialogue;
  lang: Lang;
  t: typeof T[Lang];
  open: boolean;
}) {
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [answerOrder, setAnswerOrder] = useState<number[]>([]);
  const [wordBank, setWordBank] = useState(
    dialogue.sentenceBuilder.tokens.map((_, index) => index).reverse(),
  );
  const [sentenceResult, setSentenceResult] = useState<"correct" | "incorrect" | null>(null);
  const correctSentence = answerOrder.length === dialogue.sentenceBuilder.tokens.length
    && answerOrder.every((tokenIndex, position) => tokenIndex === position);
  const correctChoiceIndex = dialogue.comprehension.choices.findIndex(choice => choice.correct);

  const addToken = (tokenIndex: number) => {
    setAnswerOrder(order => [...order, tokenIndex]);
    setWordBank(tokens => tokens.filter(index => index !== tokenIndex));
    setSentenceResult(null);
  };
  const removeToken = (tokenIndex: number) => {
    setAnswerOrder(order => order.filter(index => index !== tokenIndex));
    setWordBank(tokens => [...tokens, tokenIndex]);
    setSentenceResult(null);
  };
  const resetSentence = () => {
    setAnswerOrder([]);
    setWordBank(dialogue.sentenceBuilder.tokens.map((_, index) => index).reverse());
    setSentenceResult(null);
  };

  return (
    <details className="panel dialogue-card" open={open}>
      <summary className="dialogue-summary">
        <span className="dialogue-title-copy">
          <span className="eyebrow">HSK {dialogue.level}</span>
          <strong>{dialogue.title[lang]}</strong>
          <small>{dialogue.situation[lang]}</small>
        </span>
        <span className="dialogue-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div className="dialogue-content">
        <p className="muted dialogue-context">{dialogue.context[lang]}</p>
        <section className="dialogue-transcript" aria-label={dialogue.situation[lang]}>
          {dialogue.lines.map((line, index) => {
            const speaker = dialogue.speakers[line.speaker];
            if (!speaker) throw new Error(`Dialogue "${dialogue.id}" references missing speaker "${line.speaker}".`);
            return (
              <article className="dialogue-line" key={`${dialogue.id}-${index}`}>
                <span className="dialogue-speaker">
                  <span lang="zh" dir="ltr">{speaker.zh}</span>
                  <span>{speaker[lang]}</span>
                </span>
                <div className="dialogue-line-copy">
                  <p className="dialogue-hanzi" lang="zh" dir="ltr">{line.zh}</p>
                  <p className="dialogue-pinyin" lang="zh-Latn" dir="ltr">{line.pinyin}</p>
                  <p className="dialogue-translation" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
                    {line.translations[lang]}
                  </p>
                </div>
              </article>
            );
          })}
        </section>

        <section className="dialogue-vocabulary">
          <h3>{t.keyVocabulary}</h3>
          <div className="dialogue-vocabulary-list">
            {dialogue.keyVocabulary.map(word => (
              <article className="dialogue-vocabulary-item" key={`${word.hanzi}-${word.pinyin}`}>
                <strong lang="zh" dir="ltr">{word.hanzi}</strong>
                <span lang="zh-Latn" dir="ltr">{word.pinyin}</span>
                <small lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>{word.translations[lang]}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="dialogue-exercises">
          <div className="dialogue-exercise">
            <h3>{t.comprehension}</h3>
            <p>{dialogue.comprehension.question[lang]}</p>
            <div className="dialogue-choices">
              {dialogue.comprehension.choices.map((choice, index) => {
                const checked = selectedChoice === index;
                const resultClass = checked
                  ? choice.correct ? "option-correct" : "option-incorrect"
                  : "";
                return (
                  <button key={index} type="button" className={resultClass}
                    aria-pressed={checked} onClick={() => setSelectedChoice(index)}>
                    {choice.translations[lang]}
                  </button>
                );
              })}
            </div>
            {selectedChoice !== null && <p className={`dialogue-feedback ${selectedChoice === correctChoiceIndex ? "feedback-success" : "feedback-error"}`}
              role="status">
              {selectedChoice === correctChoiceIndex ? t.correctAnswer : t.incorrectAnswer}
            </p>}
          </div>

          <div className="dialogue-exercise">
            <h3>{t.sentenceBuilder}</h3>
            <p>{dialogue.sentenceBuilder.instruction[lang]}</p>
            <div className="sentence-answer dialogue-token-area" role="group" aria-label={t.sentenceAnswerArea} dir="ltr">
              {answerOrder.map(tokenIndex => (
                <button type="button" key={tokenIndex} lang="zh" onClick={() => removeToken(tokenIndex)}>
                  {dialogue.sentenceBuilder.tokens[tokenIndex]}
                </button>
              ))}
            </div>
            <div className="sentence-tiles dialogue-token-bank" role="group" aria-label={t.sentenceWordBank} dir="ltr">
              {wordBank.map(tokenIndex => (
                <button type="button" key={tokenIndex} lang="zh"
                  onClick={() => addToken(tokenIndex)}>
                  {dialogue.sentenceBuilder.tokens[tokenIndex]}
                </button>
              ))}
            </div>
            <div className="dialogue-builder-actions">
              <button type="button" className="btn on" onClick={() => setSentenceResult(correctSentence ? "correct" : "incorrect")}>
                {t.checkSentence}
              </button>
              <button type="button" className="text-button" onClick={resetSentence}>{t.resetSentence}</button>
            </div>
            {sentenceResult && <p className={`dialogue-feedback ${sentenceResult === "correct" ? "feedback-success" : "feedback-error"}`}
              role="status">
              {sentenceResult === "correct" ? t.sentenceComplete : t.sentenceTryAgain}
            </p>}
            {sentenceResult === "correct" && <div className="dialogue-answer-note">
              <span lang="zh-Latn" dir="ltr">{dialogue.sentenceBuilder.pinyin}</span>
              <span lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>{dialogue.sentenceBuilder.translations[lang]}</span>
            </div>}
          </div>
        </section>
      </div>
    </details>
  );
}
