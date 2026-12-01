"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";
type Props = {
  lightLabel: string;
  darkLabel: string;
  switchToLightLabel: string;
  switchToDarkLabel: string;
  errorLabel: string;
};

const STORAGE_KEY = "xuevia-theme";

export default function ThemeToggle({
  lightLabel,
  darkLabel,
  switchToLightLabel,
  switchToDarkLabel,
  errorLabel,
}: Props) {
  const [theme, setTheme] = useState<Theme>("light");
  const [error, setError] = useState("");

  useEffect(() => {
    const root = document.documentElement;
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystemTheme = (isDark: boolean) => {
      setTheme(isDark ? "dark" : "light");
      delete root.dataset.theme;
    };

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
        root.dataset.theme = saved;
      } else {
        applySystemTheme(systemTheme.matches);
      }
    } catch (reason) {
      console.error("Could not read the theme preference.", reason);
      setError(errorLabel);
      applySystemTheme(systemTheme.matches);
    }

    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(STORAGE_KEY)) return;
      } catch (reason) {
        console.error("Could not read the theme preference.", reason);
        setError(errorLabel);
        return;
      }
      applySystemTheme(event.matches);
    };
    systemTheme.addEventListener("change", handleSystemThemeChange);
    return () => systemTheme.removeEventListener("change", handleSystemThemeChange);
  }, [errorLabel]);

  const toggle = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem(STORAGE_KEY, nextTheme);
      setError("");
    } catch (reason) {
      console.error("Could not save the theme preference.", reason);
      setError(errorLabel);
    }
  };

  const switchLabel = theme === "dark" ? switchToLightLabel : switchToDarkLabel;
  return (
    <div className="theme-control">
      <button
        className="theme-toggle"
        type="button"
        aria-label={switchLabel}
        aria-pressed={theme === "dark"}
        title={switchLabel}
        onClick={toggle}
      >
        <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
        <span>{theme === "dark" ? darkLabel : lightLabel}</span>
      </button>
      {error && <span className="theme-error" role="status">{error}</span>}
    </div>
  );
}
