"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase";

export default function ResetPassword() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setFailed(false);
    if (password !== confirmation) {
      setFailed(true);
      setMessage(t.passwordsDoNotMatch);
      return;
    }
    if (!supabase) {
      setFailed(true);
      setMessage(t.supabaseNotConfigured);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmation("");
      setComplete(true);
      setMessage(t.passwordUpdated);
    } catch (error) {
      setFailed(true);
      setMessage(`${t.passwordUpdateError} ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell login-page">
        <section className="panel login-panel">
          <h1>{t.resetPassword}</h1>
          {complete ? <Link className="btn on" href="/dashboard">{t.dashboard}</Link> : (
            <form onSubmit={submit}>
              <label htmlFor="new-password">{t.newPassword}</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={8}
                required value={password} onChange={event => setPassword(event.target.value)} />
              <small className="password-hint">{t.passwordHint}</small>
              <label htmlFor="confirm-password">{t.confirmPassword}</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={8}
                required value={confirmation} onChange={event => setConfirmation(event.target.value)} />
              <button className="btn on auth-submit" type="submit" disabled={busy}>
                {busy ? "…" : t.resetPassword}
              </button>
            </form>
          )}
          {message && <p className={failed ? "notice error-notice" : "notice success-notice"} role="status">{message}</p>}
        </section>
      </main>
    </>
  );
}
