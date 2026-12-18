"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { T } from "@/lib/i18n";
import { BrandIcon } from "@/components/BrandAsset";
import LoadingScreen from "@/components/LoadingScreen";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { getSafeRedirectPath } from "@/lib/auth-redirect";

type AuthMode = "login" | "register" | "recovery";

export default function Login() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setCheckingAccount(false);
      return;
    }
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (active) setSignedInEmail(data.session?.user.email ?? null);
    }).catch(error => {
      if (active) {
        setFailed(true);
        setMessage(`${t.error} ${String(error)}`);
      }
    }).finally(() => { if (active) setCheckingAccount(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedInEmail(session?.user.email ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [t.error]);

  useEffect(() => {
    const authError = new URLSearchParams(window.location.search).get("authError");
    const errorMessage = authError === "provider"
      ? t.googleAuthorizationFailed
      : authError === "recovery"
        ? t.recoveryLinkError
      : authError === "exchange"
        ? t.googleSessionFailed
        : authError === "callback"
          ? t.supabaseCallbackError
          : null;
    if (errorMessage) {
      setFailed(true);
      setMessage(errorMessage);
    }
  }, [t.googleAuthorizationFailed, t.googleSessionFailed, t.supabaseCallbackError, t.recoveryLinkError]);

  const submitRecovery = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setFailed(false);
    if (!supabase) {
      setFailed(true);
      setMessage(t.supabaseNotConfigured);
      return;
    }
    setBusy(true);
    try {
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", "/reset-password");
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: callback.toString(),
      });
      if (error) throw error;
      setMessage(t.recoveryEmailSent);
    } catch (error) {
      console.error("Could not request a password recovery email.", error instanceof Error ? error.name : "UnknownError");
      setFailed(true);
      setMessage(t.recoveryRequestError);
    } finally {
      setBusy(false);
    }
  };

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setFailed(false);
    if (!supabase) {
      setFailed(true);
      setMessage(t.supabaseNotConfigured);
      return;
    }
    setBusy(true);
    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(getPostAuthDestination())}`,
          },
        });
        if (error) throw error;
        if (data.session) {
          window.location.assign(getPostAuthDestination());
          return;
        }
        setMessage(t.registrationCheckEmail);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (!data.session) throw new Error(t.signInError);
        window.location.assign(getPostAuthDestination());
      }
    } catch (error) {
      setFailed(true);
      setMessage(`${mode === "register" ? t.registrationError : t.signInError} ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    setMessage("");
    setFailed(false);
    if (!supabase) {
      setFailed(true);
      setMessage(t.supabaseNotConfigured);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(getPostAuthDestination())}`,
        },
      });
      if (error) throw error;
    } catch (error) {
      setFailed(true);
      setMessage(`${t.googleSignInError} ${error instanceof Error ? error.message : String(error)}`);
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setSignedInEmail(null);
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(`${t.signOutError} ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const getPostAuthDestination = () =>
    getSafeRedirectPath(new URLSearchParams(window.location.search).get("next"));

  if (!ready || checkingAccount) return <LoadingScreen />;
  return (
    <>
      <Header s={s} />
      <main className="page-shell login-page">
        <section className="panel login-panel">
          <BrandIcon className="session-icon" />
          <p className="eyebrow">{signedInEmail ? t.account : t.loginRegister}</p>
          {signedInEmail ? <>
            <h1>{t.welcomeBack}</h1>
            <p className="muted">{t.signedInAs} <strong>{signedInEmail}</strong></p>
            <div className="auth-actions">
              <button className="btn on" onClick={() => router.push("/dashboard")}>{t.dashboard}</button>
              <button className="btn" onClick={() => void signOut()} disabled={busy}>{busy ? "…" : t.signOut}</button>
            </div>
          </> : mode === "recovery" ? <>
            <h1>{t.forgotPassword}</h1>
            <p className="muted">{t.recoveryInstructions}</p>
            <form onSubmit={submitRecovery}>
              <label htmlFor="recovery-email">{t.email}</label>
              <input id="recovery-email" type="email" autoComplete="email" required value={email}
                onChange={event => setEmail(event.target.value)} />
              <button className="btn on auth-submit" type="submit" disabled={busy}>
                {busy ? "…" : t.sendRecoveryEmail}
              </button>
              <button className="btn" type="button" disabled={busy}
                onClick={() => { setMode("login"); setMessage(""); setFailed(false); }}>{t.backToSignIn}</button>
            </form>
          </> : <>
            <h1>{mode === "login" ? t.login : t.createAccount}</h1>
            <p className="muted">{mode === "login" ? t.signInHint : t.registerHint}</p>
            <button type="button" className="btn google-button" onClick={() => void signInWithGoogle()} disabled={busy}>
              <GoogleMark />{busy ? "…" : t.continueWithGoogle}
            </button>
            <div className="auth-divider"><span>{t.orContinueWithEmail}</span></div>
            <div className="auth-mode-switch" role="group" aria-label={t.loginRegister}>
              <button type="button" className={mode === "login" ? "selected" : ""} aria-pressed={mode === "login"}
                onClick={() => { setMode("login"); setMessage(""); }}>{t.login}</button>
              <button type="button" className={mode === "register" ? "selected" : ""} aria-pressed={mode === "register"}
                onClick={() => { setMode("register"); setMessage(""); }}>{t.register}</button>
            </div>
            <form onSubmit={submitCredentials}>
              <label htmlFor="email">{t.email}</label>
              <input id="email" type="email" autoComplete="email" required value={email}
                onChange={event => setEmail(event.target.value)} />
              <label htmlFor="password">{t.password}</label>
              <input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={8} required value={password} onChange={event => setPassword(event.target.value)} />
              {mode === "register" && <small className="password-hint">{t.passwordHint}</small>}
              {mode === "login" && <button className="text-button" type="button" disabled={busy}
                onClick={() => { setMode("recovery"); setMessage(""); setFailed(false); }}>{t.forgotPassword}</button>}
              <button className="btn on auth-submit" type="submit" disabled={busy}>
                {busy ? "…" : mode === "login" ? t.login : t.createAccount}
              </button>
            </form>
          </>}
          {message && <p className={failed ? "notice error-notice" : "notice success-notice"} role="status">{message}</p>}
        </section>
      </main>
    </>
  );
}

function GoogleMark() {
  return <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" transform="translate(0 5)" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.14-10.17 7.14-17.56z" transform="translate(0 -1)" />
    <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19z" transform="translate(0 5)" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.62-5.91c-2.12 1.42-4.84 2.26-8.28 2.26-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" transform="translate(0 -1)" />
  </svg>;
}
