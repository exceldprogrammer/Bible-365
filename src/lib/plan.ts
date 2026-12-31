import { addDays, diffDays, isSunday, type Day } from './dates.ts';

/** [book, track (0 Old Testament, 1 New Testament, 2 Psalms and Proverbs), chapters: [words per verse, verses that start a paragraph]] */
export type Structure = [string, number, [number[], number[]][]][];
/** v is the verse range when a chapter is split over several days. */
export interface Reading { b: string; c: number; v?: [number, number]; end: boolean; w: number }
export interface PlanDay { date: Day; readings: Reading[] }

interface Chapter { b: string; c: number; w: number[]; s: Set<number> }
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const WORDS_PER_MINUTE = 200;
const ONE_CHAPTER = new Set(['Obadiah', 'Philemon', '2 John', '3 John', 'Jude']);

export const minutes = (rs: Reading[]) => Math.max(1, Math.round(sum(rs.map((r) => r.w)) / WORDS_PER_MINUTE));
export const chapterName = (r: { b: string; c: number }) => (ONE_CHAPTER.has(r.b) ? r.b : `${r.b} ${r.c}`);
export function label(r: Reading) {
  if (!r.v) return chapterName(r);
  return `${r.b} ${r.c}:${r.v[0] === r.v[1] ? r.v[0] : `${r.v[0]}–${r.v[1]}`}`;
}
/** "Genesis 1–3, Matthew 1 and Psalm 1" */
export function summary(rs: Reading[]) {
  const runs: { r: Reading; to: number }[] = [];
  for (const r of rs) {
    const last = runs[runs.length - 1];
    if (last && !r.v && !last.r.v && last.r.b === r.b && last.to === r.c - 1) last.to = r.c;
    else runs.push({ r, to: r.c });
  }
  const parts = runs.map(({ r, to }) => (to > r.c ? `${r.b} ${r.c}–${to}` : label(r)));
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** Split one chapter into k runs of verses, preferring to break where a paragraph starts. */
function cut(ch: Chapter, k: number): Reading[] {
  const n = ch.w.length;
  if (k > n) k = n;
  const cum = [0];
  for (const x of ch.w) cum.push(cum[cum.length - 1] + x);
  const total = cum[n], psalm119 = ch.b === 'Psalm' && ch.c === 119;
  const edges = [1];
  for (let i = 1; i < k; i++) {
    const want = (total * i) / k;
    let best = 0, bestCost = Infinity;
    for (let v = edges[i - 1] + 1; n - v + 1 >= k - i; v++) {
      if (psalm119 && k <= 22 && v % 8 !== 1) continue;
      const cost = Math.abs(cum[v - 1] - want) + (ch.s.has(v) || psalm119 ? 0 : (total / k) * 0.22);
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
    edges.push(best);
  }
  edges.push(n + 1);
  return Array.from({ length: k }, (_, i) => {
    const a = edges[i], z = edges[i + 1] - 1;
    return { b: ch.b, c: ch.c, ...(k > 1 ? { v: [a, z] as [number, number] } : {}), end: z === n, w: cum[z] - cum[a - 1] };
  });
}

/** Split items into `days` runs so each day's words, added to what the day already has, stay close to the average. */
function group(items: Reading[], base: number[]): Reading[][] {
  const days = base.length, n = items.length;
  const cum = [0];
  for (const x of items) cum.push(cum[cum.length - 1] + x.w);
  const mean = (sum(base) + cum[n]) / days;
  const widest = Math.max(14, Math.ceil((n / days) * 5));
  let cost = new Float64Array(n + 1).fill(Infinity);
  cost[0] = 0;
  const prev: Int32Array[] = [];
  for (let d = 1; d <= days; d++) {
    const next = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1);
    for (let j = d; j <= n - (days - d); j++) {
      for (let i = j - 1; i >= d - 1 && i >= j - widest; i--) {
        if (cost[i] === Infinity) continue;
        const off = base[d - 1] + cum[j] - cum[i] - mean, v = cost[i] + off * off;
        if (v < next[j]) { next[j] = v; from[j] = i; }
      }
    }
    prev.push(from);
    cost = next;
  }
  const out: Reading[][] = [];
  for (let d = days - 1, j = n; d >= 0; d--) { const i = prev[d][j]; out.unshift(items.slice(i, j)); j = i; }
  return out;
}

function onePerDay(chapters: Chapter[], days: number): Reading[][] {
  if (chapters.length > days) return group(chapters.flatMap((c) => cut(c, 1)), new Array(days).fill(0));
  const size = chapters.map((c) => sum(c.w)), k = chapters.map(() => 1);
  for (let left = days - chapters.length; left > 0; left--) {
    let i = 0;
    for (let j = 1; j < k.length; j++) if (size[j] / k[j] > size[i] / k[i]) i = j;
    k[i]++;
  }
  return chapters.flatMap((c, i) => cut(c, k[i])).map((r) => [r]);
}

export const readingDays = (start: Day, end: Day) =>
  Array.from({ length: diffDays(start, end) + 1 }, (_, i) => addDays(start, i)).filter((d) => !isSunday(d));

/** The whole Bible once between two dates: Old Testament, New Testament and a Psalm or Proverb, Monday to Saturday. */
export function makePlan(structure: Structure, start: Day, end: Day): PlanDay[] {
  const dates = readingDays(start, end);
  const tracks: Chapter[][] = [[], [], []];
  for (const [b, t, chs] of structure) chs.forEach(([w, s], i) => tracks[t].push({ b, c: i + 1, w, s: new Set(s) }));
  const nt = onePerDay(tracks[1], dates.length), pp = onePerDay(tracks[2], dates.length);
  const ot = group(tracks[0].flatMap((c) => cut(c, 1)), dates.map((_, i) => sum([...nt[i], ...pp[i]].map((r) => r.w))));
  return dates.map((date, i) => ({ date, readings: [...ot[i], ...nt[i], ...pp[i]] }));
}

export const TOTAL_CHAPTERS = 1189;
export const TOTAL_WORDS = 789_600;
export const YEAR_END: Day = '2027-12-31';
export const LAUNCH: Day = '2027-01-01';
/** A full year of reading from the start date. */
export const yearFrom = (start: Day) => addDays(start, 364);
export const paceMinutes = (start: Day, end: Day) => Math.round(TOTAL_WORDS / readingDays(start, end).length / WORDS_PER_MINUTE);
