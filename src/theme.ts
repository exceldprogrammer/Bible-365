// index.html applies the saved choice before the first paint; this changes it afterwards.
export type Theme = 'auto' | 'light' | 'dark';
const KEY = 'b365:theme', dark = matchMedia('(prefers-color-scheme: dark)');
export const theme = (): Theme => { try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'auto'; } catch { return 'auto'; } };
const apply = () => { const t = theme(); document.documentElement.dataset.theme = t === 'auto' ? (dark.matches ? 'dark' : 'light') : t; };
export function setTheme(t: Theme) { try { localStorage.setItem(KEY, t); } catch { /* storage is blocked */ } apply(); }
export const isDark = () => document.documentElement.dataset.theme === 'dark';
dark.addEventListener('change', apply);
