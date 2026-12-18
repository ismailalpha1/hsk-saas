"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { isLessonComplete } from "@/lib/course";
import { isMastered } from "@/lib/srs";
import { useApp } from "@/lib/store";
import { loadWords, Word } from "@/lib/words";
import { supabase } from "@/lib/supabase";

export default function Profile() {
  const { s, ready, syncError } = useApp();
  const t = T[s.lang];
  const [user, setUser] = useState<User | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setError(t.supabaseNotConfigured);
      return;
    }
    let active = true;
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (authError) throw authError;
      if (active) setUser(data.user);
    }).catch(reason => {
      if (active) setError(`${t.profileLoadError} ${String(reason)}`);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(session?.user ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [t.profileLoadError, t.supabaseNotConfigured]);

  useEffect(() => {
    let active = true;
    loadWords(s.level)
      .then(result => { if (active) setWords(result); })
      .catch(reason => { if (active) setError(`${t.searchError} ${String(reason)}`); });
    return () => { active = false; };
  }, [s.level, t.searchError]);

  const stats = useMemo(() => {
    const studied = words.filter(word => (s.cards[word.id]?.reviews ?? 0) > 0);
    const mastered = studied.filter(word => isMastered(s.cards[word.id]));
    const totalQuestions = s.history.reduce((total, quiz) => total + quiz.total, 0);
    const correctAnswers = s.history.reduce((total, quiz) => total + quiz.score, 0);
    return {
      studied: studied.length,
      mastered: mastered.length,
      accuracy: totalQuestions ? Math.round(correctAnswers / totalQuestions * 100) : 0,
      completedLessons: Object.entries(s.lessonProgress)
        .filter(([id, progress]) => id.includes("-lesson-") && isLessonComplete(progress)).length,
    };
  }, [s.cards, s.history, s.lessonProgress, words]);

  if (!ready) return <LoadingScreen />;
  const displayName = typeof user?.user_metadata?.full_name === "string"
    ? user.user_metadata.full_name
    : typeof user?.user_metadata?.name === "string" ? user.user_metadata.name : "";
  const provider = typeof user?.app_metadata?.provider === "string"
    ? user.app_metadata.provider
    : "";
  const locale = s.lang === "ar" ? "ar" : s.lang === "fr" ? "fr" : "en";

  return (
    <>
      <Header s={s} />
      <main className="page-shell profile-page">
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.account}</p>
          <h1>{t.profileTitle}</h1>
          <p className="muted">{t.sub}</p>
        </section>
        {(syncError || error) && <p className="notice error-notice" role="status">{syncError || error}</p>}

        <section className="panel profile-account-panel">
          <div className="section-heading">
            <div><p className="eyebrow">{t.profileTitle}</p><h2>{displayName || user?.email || t.accountDetails}</h2></div>
            <Link className="btn" href="/dashboard">{t.dashboard}</Link>
          </div>
          <dl className="profile-details">
            <div><dt>{t.emailAddress}</dt><dd>{user?.email || "—"}</dd></div>
            <div><dt>{t.accountProvider}</dt><dd>{provider || "—"}</dd></div>
            <div><dt>{t.memberSince}</dt><dd>{user?.created_at
              ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(user.created_at))
              : "—"}</dd></div>
            <div><dt>{t.currentLevel}</dt><dd>HSK {s.level}</dd></div>
          </dl>
        </section>

        <section className="stats-grid profile-stats" aria-label={t.statistics}>
          <article className="stat-card"><span className="stat-icon">字</span><p>{t.wordsStudied}</p><strong>{stats.studied}</strong></article>
          <article className="stat-card"><span className="stat-icon">✓</span><p>{t.wordsMastered}</p><strong>{stats.mastered}</strong></article>
          <article className="stat-card"><span className="stat-icon">%</span><p>{t.quizAccuracy}</p><strong>{stats.accuracy}%</strong></article>
          <article className="stat-card"><span className="stat-icon">学</span><p>{t.lessonsCompleted}</p><strong>{stats.completedLessons}</strong></article>
          <article className="stat-card"><span className="stat-icon">🔥</span><p>{t.streak}</p><strong>{s.streak}</strong></article>
          <article className="stat-card"><span className="stat-icon">✦</span><p>{t.xp}</p><strong>{s.xp}</strong></article>
        </section>
        <section className="panel health-preview" aria-labelledby="account-deletion-title">
          <h2 id="account-deletion-title">{t.deleteAccountRequest}</h2>
          <p className="muted">{t.deleteAccountInstructions}</p>
          <a className="btn" href="mailto:ijalali626@gmail.com?subject=Xuevia%20account%20deletion%20request">
            {t.deleteAccountEmail}
          </a>
        </section>
      </main>
    </>
  );
}
