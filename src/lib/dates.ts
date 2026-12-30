// Dates are plain "YYYY-MM-DD" strings in the reader's own time zone. Arithmetic is done in UTC so clock changes cannot shift a day.
export type Day = string;
const MS = 864e5;
export const toMs = (d: Day) => Date.parse(d + 'T00:00:00Z');
export const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: Day, n: number): Day => fromMs(toMs(d) + n * MS);
export const diffDays = (a: Day, b: Day) => Math.round((toMs(b) - toMs(a)) / MS);
export const isSunday = (d: Day) => new Date(toMs(d)).getUTCDay() === 0;
export const monthOf = (d: Day) => d.slice(0, 7);
export function localToday(now = new Date()): Day {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' });
  return (d: Day) => f.format(toMs(d));
};
export const longDate = fmt({ day: 'numeric', month: 'long' });
export const weekday = fmt({ weekday: 'long' });
export const monthName = fmt({ month: 'long' });
export const fullDate = (d: Day) => `${weekday(d)} ${longDate(d)}`;
