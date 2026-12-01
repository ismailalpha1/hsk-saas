"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/lib/i18n";
import { State } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import ThemeToggle from "@/components/ThemeToggle";
export default function Header({ s }: { s: State }) {
  const t = T[s.lang];
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [accountStatusError, setAccountStatusError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (active) setSignedIn(Boolean(data.session));
    }).catch(() => {
      if (active) {
        setSignedIn(false);
        setAccountStatusError(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(Boolean(session));
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const navLinks = [
    ["/dashboard", t.dashboard],
    ["/dialogues", t.dialogues],
    ["/session", t.startSession],
    ["/journey", t.journey],
    ["/stats", t.statistics],
    ["/social", t.social],
    ["/vocabulary", t.vocabulary],
    ["/learn", t.learn],
    ["/quiz", t.quiz],
  ] as const;
  return (
    <>
      {menuOpen && <button className="menu-backdrop" aria-label={t.closeMenu} onClick={() => setMenuOpen(false)} />}
      <header className={`site-header ${menuOpen ? "menu-is-open" : ""}`}>
        <div className="sidebar-brand">
          <Link href="/dashboard" className="logo" aria-label="Xuevia">
            <span className="brand-mark" aria-hidden="true">学</span>
            <span>Xuevia</span>
          </Link>
          <ThemeToggle
            lightLabel={t.themeLight}
            darkLabel={t.themeDark}
            switchToLightLabel={t.switchToLightTheme}
            switchToDarkLabel={t.switchToDarkTheme}
            errorLabel={t.themePreferenceError}
          />
        </div>
        <nav id="primary-navigation" className={menuOpen ? "mobile-open" : ""} aria-label={t.mainNavigation}>
          {navLinks.map(([href, label]) => <Link key={href} href={href}
            aria-current={pathname === href ? "page" : undefined}
            onClick={() => setMenuOpen(false)}>{label}</Link>)}
        </nav>
        <div className="header-stats" aria-label={`${s.streak} day streak, ${s.xp} XP`}>
          <div className="sidebar-progress">
            <span>{s.streak} 🔥</span><span>{s.xp} XP</span>
          </div>
          <Link href="/login" aria-label={accountStatusError ? t.authStatusUnavailable : signedIn ? t.account : t.login}>
            {accountStatusError ? t.authStatusUnavailable : signedIn ? t.account : t.login}
          </Link>
        </div>
        <button className="menu-toggle" type="button" aria-label={menuOpen ? t.closeMenu : t.openMenu}
          aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(open => !open)}>
          <span /><span /><span />
        </button>
      </header>
    </>
  );
}
