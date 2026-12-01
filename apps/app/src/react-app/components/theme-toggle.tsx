import { useCallback, useEffect, useState } from "react";
import { TbMoon, TbSun } from "react-icons/tb";

type Theme = "light" | "dark";

const STORAGE_KEY = "kekr-theme";

function readInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* storage tidak tersedia, abaikan */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/** Mengelola class `dark` pada <html> dan menyimpan pilihan user. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }, [theme]);

  const toggle = useCallback(() => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* abaikan */
    }
  }, [theme]);

  return { theme, toggle };
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-none border border-transparent text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:ring-2 focus-visible:ring-radar-primary/40 aria-expanded:bg-radar-soft md:size-9"
    >
      <TbSun
        className={`absolute size-4.5 transition-[transform,opacity] duration-300 motion-reduce:transition-none ${
          isDark
            ? "scale-50 rotate-90 opacity-0"
            : "scale-100 rotate-0 opacity-100"
        }`}
      />
      <TbMoon
        className={`absolute size-4.5 transition-[transform,opacity] duration-300 motion-reduce:transition-none ${
          isDark
            ? "scale-100 rotate-0 opacity-100"
            : "scale-50 -rotate-90 opacity-0"
        }`}
      />
    </button>
  );
}
