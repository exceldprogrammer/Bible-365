import { addDays, isSunday, monthOf, type Day } from './dates.ts';
import type { PlanDay, Reading } from './plan.ts';

/** "2027-01-01|0" (plan date and reading number) to the day it was read. */
export type Ticks = Record<string, Day>;
export const key = (date: Day, i: number) => `${date}|${i}`;
export interface Item { date: Day; i: number; r: Reading; done: boolean }
export type DayState = 'read' | 'late' | 'free' | 'missed' | 'today' | 'sunday' | 'todo';

export const itemsOf = (d: PlanDay, t: Ticks): Item[] => d.readings.map((r, i) => ({ date: d.date, i, r, done: key(d.date, i) in t }));
export const complete = (d: PlanDay, t: Ticks) => d.readings.every((_, i) => key(d.date, i) in t);
/** Finished on the day, or ahead of it. "Mark yesterday as read" records yesterday's date, so it counts. */
export const onTime = (d: PlanDay, t: Ticks) => d.readings.every((_, i) => { const x = t[key(d.date, i)]; return x !== undefined && x <= d.date; });

/**
 * Streak rules: each reading day finished on time adds one. One missed day a calendar month is covered by that month's
 * free day, which is only used when there is a streak to protect. Another miss ends the streak. Sundays never count.
 */
export function streaks(plan: PlanDay[], t: Ticks, today: Day) {
  let now = 0, longest = 0;
  const free: Record<string, Day> = {};
  for (const d of plan) {
    if (d.date > today) break;
    if (onTime(d, t)) now++;
    else if (d.date === today) break;
    else if (now > 0 && !free[monthOf(d.date)]) free[monthOf(d.date)] = d.date;
    else now = 0;
    longest = Math.max(longest, now);
  }
  return { now, longest, free, freeUsed: free[monthOf(today)] as Day | undefined };
}

export function chaptersRead(plan: PlanDay[], t: Ticks) {
  const parts = new Map<string, boolean>();
  for (const d of plan) d.readings.forEach((r, i) => {
    const id = `${r.b} ${r.c}`;
    parts.set(id, (parts.get(id) ?? true) && key(d.date, i) in t);
  });
  let n = 0;
  for (const done of parts.values()) if (done) n++;
  return n;
}

/** Unread readings from days before today, oldest first. */
export const behind = (plan: PlanDay[], t: Ticks, today: Day) =>
  plan.filter((d) => d.date < today).flatMap((d) => itemsOf(d, t)).filter((x) => !x.done);

/** Yesterday's plan day if it can still be marked as read. */
export function yesterday(plan: PlanDay[], t: Ticks, today: Day) {
  const y = addDays(today, -1);
  const d = plan.find((x) => x.date === y);
  return d && !complete(d, t) ? d : undefined;
}

export function dayState(date: Day, d: PlanDay | undefined, t: Ticks, today: Day, free: Record<string, Day>): DayState {
  if (date === today && !(d && complete(d, t))) return 'today';
  if (!d) return isSunday(date) ? 'sunday' : 'todo';
  if (free[monthOf(date)] === date) return 'free';
  if (complete(d, t)) return onTime(d, t) ? 'read' : 'late';
  return date < today ? 'missed' : 'todo';
}

export type CatchUp = 'sunday' | 'now' | 'daily';
/** Older readings to show in today's list, given how the reader chose to catch up. */
export function catchUpItems(plan: PlanDay[], t: Ticks, today: Day, mode: CatchUp | null): Item[] {
  const past = plan.filter((d) => d.date < today).flatMap((d) => itemsOf(d, t));
  const open = past.filter((x) => !x.done);
  const doneToday = past.filter((x) => t[key(x.date, x.i)] === today);
  const order = (a: Item[]) => a.sort((x, y) => (x.date === y.date ? x.i - y.i : x.date < y.date ? -1 : 1));
  // On Sundays, and once the plan is over, there is nothing new, so everything left is shown.
  if (!plan.some((d) => d.date === today) || mode === 'now') return order([...doneToday, ...open]);
  if (mode === 'daily') return order([...doneToday, ...(doneToday.length ? [] : open.slice(0, 1))]);
  return order(doneToday);
}
