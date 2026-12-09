"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { T } from "@/lib/i18n";
import { State } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import ThemeToggle from "@/components/ThemeToggle";
import { BrandLogo } from "@/components/BrandAsset";
export default function Header({ s }: { s: State }) {
  const t = T[s.lang];
  const pathname = usePathname();
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [accountStatusError, setAccountStatusError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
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

  const signOut = async () => {
    if (!supabase || signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setSignedIn(false);
      setMenuOpen(false);
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Could not sign out from the sidebar.", error);
      setSignOutError(t.signOutError);
    } finally {
      setSigningOut(false);
    }
  };

  const navLinks = [
    ["/dashboard", t.dashboard],
    ["/dialogues", t.dialogues],
    ["/speaking", t.speaking],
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
          <BrandLogo href="/dashboard" label="Xuevia" variant="icon" />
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
          {signedIn && <button className="sidebar-signout" type="button"
            onClick={() => void signOut()} disabled={signingOut}>
            {signingOut ? `${t.signOut}…` : t.signOut}
          </button>}
          {signOutError && <p className="sidebar-signout-error" role="alert">{signOutError}</p>}
        </nav>
        <div className="header-stats" aria-label={`${s.streak} day streak, ${s.xp} XP`}>
          <div className="sidebar-progress">
            <span>{s.streak} 🔥</span><span>{s.xp} XP</span>
          </div>
          <Link href={signedIn ? "/profile" : "/login"} aria-label={accountStatusError ? t.authStatusUnavailable : signedIn ? t.account : t.login}>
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
