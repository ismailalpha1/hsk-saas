"use client";

import { FormEvent, useState } from "react";

export default function LeadCaptureForm({ enabled }: { enabled: boolean }) {
  const [email, setEmail] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  if (!enabled) {
    return <p className="lead-status notice" role="status">
      Email copies are temporarily unavailable. The PDF can be downloaded directly above.
    </p>;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch("/api/marketing/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          marketingConsent,
          locale: "en",
          tags: ["beginner"],
          website: (event.currentTarget.elements.namedItem("website") as HTMLInputElement).value,
        }),
      });
      const result = await response.json() as { error?: string; deliveryStatus?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save your request.");
      setEmail("");
      setMarketingConsent(false);
      setMessage(result.deliveryStatus === "pending_configuration"
        ? "Your request is saved. Email delivery is not active yet; the Starter Pack link and email provider still need configuration."
        : "Your request has been received.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Could not save your request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="lead-capture-form" onSubmit={submit}>
      <label htmlFor="starter-pack-email">Email address</label>
      <div className="lead-capture-controls">
        <input id="starter-pack-email" name="email" type="email" autoComplete="email"
          maxLength={254} required value={email} onChange={event => setEmail(event.target.value)} />
        <button className="btn on" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Request the Starter Pack"}
        </button>
      </div>
      <label className="lead-consent">
        <input type="checkbox" checked={marketingConsent}
          onChange={event => setMarketingConsent(event.target.checked)} />
        <span>
          Yes, I’d also like occasional Chinese-learning tips and Xuevia updates by email.
          This is optional and separate from the Starter Pack request; I can unsubscribe at any time.
        </span>
      </label>
      <p className="lead-privacy-note">
        We store your email, language, request tags, and any consent record in Xuevia&apos;s Supabase database.
        No email provider is currently selected. For access or deletion requests, contact{" "}
        <a href="mailto:ijalali626@gmail.com">Xuevia</a>. A retention period and provider-specific privacy notice
        must be finalized before email delivery is activated.
      </p>
      <label className="lead-honeypot" aria-hidden="true">
        Leave this field empty
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
      {message && <p className={failed ? "lead-status error-notice" : "lead-status notice"} role="status">{message}</p>}
    </form>
  );
}
