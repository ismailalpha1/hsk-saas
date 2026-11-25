"use client";
import { FormEvent, useState } from "react";
import Header from "@/components/Header";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setFailed(false);
    if (!supabase) {
      setFailed(true);
      setMessage("Supabase is not configured in .env.local.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setMessage(t.sent);
    } catch (error) {
      setFailed(true);
      setMessage(`${t.signInError} ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <main className="loading-screen" aria-live="polite">…</main>;
  return (
    <>
      <Header s={s} />
      <main className="page-shell login-page">
        <section className="panel login-panel">
          <div className="session-icon">汉</div>
          <p className="eyebrow">{t.login}</p>
          <h1>{t.login}</h1>
          <p className="muted">{t.signInHint}</p>
          <form onSubmit={send}>
            <label htmlFor="email">{t.email}</label>
            <input id="email" type="email" autoComplete="email" required value={email}
              onChange={event => setEmail(event.target.value)} />
            <button className="btn on" type="submit" disabled={busy}>{busy ? "…" : t.send}</button>
          </form>
          {message && <p className={failed ? "notice error-notice" : "notice success-notice"} role="status">{message}</p>}
        </section>
      </main>
    </>
  );
}
