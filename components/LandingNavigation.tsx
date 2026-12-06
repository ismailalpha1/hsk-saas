"use client";

import { useEffect, useState } from "react";

const links = [
  ["#about", "About"],
  ["#plans", "Plans"],
  ["#roadmap", "Learning roadmap"],
  ["#starter-pack", "Starter Pack"],
  ["#contact", "Contact"],
] as const;

export default function LandingNavigation() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <>
      <button
        type="button"
        className={`landing-menu-toggle ${menuOpen ? "is-open" : ""}`}
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        aria-controls="landing-navigation"
        onClick={() => setMenuOpen(open => !open)}
      >
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </button>
      <nav id="landing-navigation" className={`landing-nav ${menuOpen ? "mobile-open" : ""}`}
        aria-label="Main navigation">
        {links.map(([href, label]) => (
          <a href={href} key={href} onClick={() => setMenuOpen(false)}>{label}</a>
        ))}
      </nav>
    </>
  );
}
