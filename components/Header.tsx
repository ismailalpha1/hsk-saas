import Link from "next/link";
import { T } from "@/lib/i18n";
import { State } from "@/lib/store";
export default function Header({ s }: { s: State }) {
  const t = T[s.lang];
  return (
    <header className="site-header">
      <Link href="/" className="logo" aria-label={t.dashboard}>汉学</Link>
      <nav aria-label="Main navigation">
        <Link href="/">{t.dashboard}</Link>
        <Link href="/journey">{t.journey}</Link>
        <Link href="/vocabulary">{t.vocabulary}</Link>
        <Link href="/learn">{t.learn}</Link>
        <Link href="/quiz">{t.quiz}</Link>
      </nav>
      <div className="header-stats" aria-label={`${s.streak} day streak, ${s.xp} XP`}>
        <span>{s.streak} 🔥</span><span>{s.xp} XP</span>
        <Link href="/login" aria-label={t.login}>{t.login}</Link>
      </div>
    </header>
  );
}
