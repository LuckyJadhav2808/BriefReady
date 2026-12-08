"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

function subscribe(onStoreChange: () => void): () => void {
  if (typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot(): boolean {
  return false;
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = useCallback((nextDark: boolean) => {
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("br-theme", nextDark ? "dark" : "light");
    } catch {
      /* storage unavailable */
    }
  }, []);

  return (
    <div
      role="group"
      aria-label="Theme"
      className={`inline-flex items-center rounded-full border border-rule bg-surface-2 p-0.5 ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme(false)}
        aria-label="Light theme"
        aria-pressed={!dark}
        title="Light theme"
        className={`flex h-7 w-7 items-center justify-center rounded-full transition-all ${
          !dark
            ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
            : "text-ink-3 hover:text-ink"
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setTheme(true)}
        aria-label="Dark theme"
        aria-pressed={dark}
        title="Dark theme"
        className={`flex h-7 w-7 items-center justify-center rounded-full transition-all ${
          dark
            ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
            : "text-ink-3 hover:text-ink"
        }`}
      >
        <Moon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
