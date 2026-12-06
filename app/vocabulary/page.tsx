"use client";
import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { isMastered } from "@/lib/srs";
import { useApp } from "@/lib/store";
import { loadWords, speak, Word } from "@/lib/words";

const LEVELS = [1, 2, 3, 4, 5, 6];
const PAGE_SIZE = 25;
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function Vocabulary() {
  const { s, updateLearningSettings, ready, toggleFavorite, saveNote, syncError } = useApp();
  const t = T[s.lang];
  const [level, setLevel] = useState(s.level);
  const [words, setWords] = useState<Word[]>([]);
  const [query, setQuery] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Word | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    loadWords(level)
      .then(result => { if (active) setWords(result); })
      .catch(reason => { if (active) setError(`${t.searchError} ${String(reason)}`); });
    return () => { active = false; };
  }, [level, t.searchError]);

  useEffect(() => {
    setNote(selected ? s.notes[selected.id] ?? "" : "");
  }, [selected, s.notes]);

  useEffect(() => { setPage(0); }, [level, query, favoriteOnly, s.favorites]);

  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    return words.filter(word => {
      if (favoriteOnly && !s.favorites.includes(word.id)) return false;
      if (!term) return true;
      return [word.hanzi, word.pinyin, word.tr.en, word.tr.ar, word.tr.fr]
        .some(value => normalize(value).includes(term));
    });
  }, [words, query, favoriteOnly, s.favorites]);
  const results = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell">
        <section className="page-intro">
          <p className="eyebrow">{t.vocabulary}</p>
          <h1>{t.searchWords}</h1>
          <p className="muted">{t.sub}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        <section className="panel search-panel">
          <label className="search-field">
            <span className="sr-only">{t.searchWords}</span>
            <span aria-hidden="true">⌕</span>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t.searchPlaceholder} />
          </label>
          <div className="search-controls">
            <label>
              <span className="sr-only">{t.level}</span>
              <select value={level} onChange={event => {
                const next = Number(event.target.value);
                setLevel(next);
                void updateLearningSettings(next, s.lang);
                setSelected(null);
              }}>
                {LEVELS.map(item => <option value={item} key={item}>HSK {item}</option>)}
              </select>
            </label>
            <button className={favoriteOnly ? "selected" : ""} aria-pressed={favoriteOnly} onClick={() => setFavoriteOnly(value => !value)}>
              ♡ {t.favorites}
            </button>
            <span className="result-count">{filtered.length} / {words.length}</span>
          </div>
        </section>

        <div className="vocabulary-layout">
          <section className="word-results" aria-label={t.vocabulary}>
            {results.length === 0 ? <div className="panel empty-state"><h2>{favoriteOnly && !s.favorites.length ? t.noFavorites : t.noResults}</h2></div> : results.map(word => {
              const isFavorite = s.favorites.includes(word.id);
              const card = s.cards[word.id];
              return (
                <article className={`word-row ${selected?.id === word.id ? "active" : ""}`} key={word.id}>
                  <button className="word-open" onClick={() => setSelected(word)} aria-label={`${t.wordDetails}: ${word.hanzi}`}>
                    <span className="word-hanzi">{word.hanzi}</span>
                    <span className="word-meta"><span className="word-pinyin">{word.pinyin}</span><span>{word.tr[s.lang]}</span></span>
                  </button>
                  <div className="word-row-actions">
                    {card?.reviews ? <span className="word-status">{isMastered(card) ? t.mastered : t.learned}</span> : null}
                    <button className="icon-button" aria-label={isFavorite ? t.unfavorite : t.favorite} aria-pressed={isFavorite}
                      onClick={() => toggleFavorite(word.id)}>{isFavorite ? "♥" : "♡"}</button>
                  </div>
                </article>
              );
            })}
            {filtered.length > PAGE_SIZE && <nav className="pagination" aria-label={t.vocabulary}>
              <button disabled={page === 0} onClick={() => setPage(value => value - 1)}>{t.previous}</button>
              <span>{page + 1} / {Math.ceil(filtered.length / PAGE_SIZE)}</span>
              <button disabled={(page + 1) * PAGE_SIZE >= filtered.length} onClick={() => setPage(value => value + 1)}>{t.next}</button>
            </nav>}
          </section>

          <aside className="panel word-detail" aria-live="polite">
            {selected ? <>
              <div className="detail-heading">
                <div><p className="eyebrow">{t.wordDetails} · HSK {selected.level}</p><h2 className="detail-hanzi">{selected.hanzi}</h2></div>
                <button className="icon-button audio-button" aria-label={t.audio} onClick={() => speak(selected.hanzi, selected.audioUrl)}>▶</button>
              </div>
              <p className="detail-pinyin">{selected.pinyin}</p>
              <dl className="translation-list">
                <div><dt>English</dt><dd>{selected.tr.en || "—"}</dd></div>
                <div><dt>العربية</dt><dd lang="ar" dir="rtl">{selected.tr.ar || "—"}</dd></div>
                <div><dt>Français</dt><dd>{selected.tr.fr || "—"}</dd></div>
              </dl>
              {selected.exampleZh ? <div className="example-box">
                <strong>{selected.exampleZh}</strong>
                {selected.examples?.[s.lang] && <p>{selected.examples[s.lang]}</p>}
              </div> : <p className="muted small-text">{t.exampleUnavailable}</p>}
              <label className="note-label">
                <span>{t.notes}</span>
                <textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} rows={3} />
              </label>
              <button className="btn on note-save" onClick={() => saveNote(selected.id, note)}>{t.saveNote}</button>
            </> : <div className="empty-detail"><span aria-hidden="true">汉</span><p>{t.wordDetails}</p></div>}
          </aside>
        </div>
      </main>
    </>
  );
}
