import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Email preferences | Xuevia",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function UnsubscribePage({
  searchParams,
}: {
  searchParams: { token?: string; result?: string };
}) {
  const token = searchParams.token ?? "";
  const validToken = /^[A-Za-z0-9_-]{40,60}$/.test(token);
  const result = searchParams.result;
  return (
    <main className="page-shell">
      <section className="panel" style={{ maxWidth: 620, margin: "10vh auto" }}>
        <p className="eyebrow">Email preferences</p>
        <h1>Unsubscribe from learning emails</h1>
        <p className="muted">
          This only changes optional Xuevia marketing emails. It does not affect important account or security emails.
        </p>
        {result === "updated" ? (
          <p role="status">Your marketing email preference has been updated. Account and security emails are unchanged.</p>
        ) : result === "invalid" || !validToken ? (
          <p role="status">This unsubscribe link is invalid, expired, or has already been used.</p>
        ) : (
          <form action="/api/marketing/unsubscribe" method="post">
            <input type="hidden" name="token" value={token} />
            <button className="btn on" type="submit">Unsubscribe</button>
          </form>
        )}
      </section>
    </main>
  );
}
