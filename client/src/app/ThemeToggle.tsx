import { useLayoutEffect, useState } from 'react';

const preferenceKey = 'ripple-theme';
const legacyKey = 'ripple.theme';

function initialTheme() {
  try {
    const saved = window.localStorage.getItem(preferenceKey) ?? window.localStorage.getItem(legacyKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Some browsers block storage in private sessions.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(initialTheme);
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    // Migrate the workspace preference once, without persisting a system default.
    try {
      if (localStorage.getItem(legacyKey) !== null) {
        localStorage.setItem(preferenceKey, theme);
        localStorage.removeItem(legacyKey);
      }
    } catch {
      // Storage may be read-only.
    }
  }, [dark, theme]);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    try {
      window.localStorage.setItem(preferenceKey, next);
    } catch {
      // The current session can still switch themes.
    }
  }

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggle}
      className="ml-auto grid h-10 w-10 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        ) : (
          <path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z" />
        )}
      </svg>
    </button>
  );
}
