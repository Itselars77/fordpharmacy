import { useEffect, useState } from 'react';

const saved = () => { try { return localStorage.getItem('ford_theme'); } catch { return null; } };
// Apply before first paint so the login page follows the theme too
document.documentElement.dataset.theme = saved() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export default function ThemeToggle() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const dark = theme === 'dark';

  function toggle() {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('ford_theme', next); } catch { /* storage blocked */ }
  }

  return (
    <button className="yt-bell-btn" onClick={toggle} title={dark ? 'Light theme' : 'Dark theme'} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {dark
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>
          : <path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z" />}
      </svg>
    </button>
  );
}