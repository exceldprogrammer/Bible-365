import { createClient, type Session } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config.ts';
import type { Day } from './lib/dates.ts';
import { makePlan, minutes, summary, type PlanDay, type Structure } from './lib/plan.ts';
import { key, type CatchUp, type Ticks } from './lib/progress.ts';

// Read before the client starts, because it clears the address once it has signed the person in.
const hash = typeof location === 'undefined' ? '' : location.hash + location.search;
export const fromResetLink = hash.includes('type=recovery'), badResetLink = hash.includes('otp_expired'), signInFailed = !badResetLink && /[#?&]error=/.test(hash);
if (badResetLink || signInFailed) history.replaceState(null, '', location.pathname);
export const db = createClient(SUPABASE_URL, SUPABASE_KEY);

/** Which ways of signing in are switched on in Supabase. */
export const ways = (): Promise<{ google: boolean; email: boolean }> =>
  fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((s) => ({ google: !!s.external.google, email: !!s.external.email }));

export interface Profile {
  start_date: Day | null; end_date: Day | null; tz: string; reads_in: 'app' | 'own'; version: 'KJV' | 'WEB';
  catch_up: CatchUp | null; catch_up_on: Day | null;
}
export interface Data { user: string; email: string; admin?: boolean; profile: Profile; plan: PlanDay[]; ticks: Ticks; reminders: string[] }

const PROFILE = 'start_date,end_date,tz,reads_in,version,catch_up,catch_up_on';
const CACHE = 'b365:data', OUTBOX = 'b365:outbox';
const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is full or blocked */ } };
const must = <T>({ data, error }: { data: T; error: { message: string } | null }): T => { if (error) throw new Error(error.message); return data; };

export const cached = () => read<Data>(CACHE);
export const remember = (d: Data) => write(CACHE, d);
export function forget() { localStorage.removeItem(CACHE); localStorage.removeItem(OUTBOX); }

export async function planFor(start: Day, end: Day): Promise<PlanDay[]> {
  const s = (await import('./data/structure.json')).default as unknown as Structure;
  return makePlan(s, start, end);
}

// Ticks are saved on this device first and sent when there is a connection, so patchy data never loses a reading.
type Outbox = Record<string, Day | null>;
let sending: Promise<void> | null = null;
export function queueTicks(changes: Outbox) { write(OUTBOX, { ...read<Outbox>(OUTBOX), ...changes }); return flush(); }
export function flush(): Promise<void> {
  return (sending ??= (async () => {
    for (;;) {
      const box = read<Outbox>(OUTBOX) ?? {}, all = Object.entries(box);
      if (!all.length) return;
      const split = (k: string) => { const [date, i] = k.split('|'); return { date, i: Number(i) }; };
      const add = all.filter(([, v]) => v).map(([k, v]) => ({ ...split(k), read_on: v }));
      if (add.length) must(await db.from('ticks').upsert(add, { onConflict: 'user_id,date,i' }));
      for (const [k] of all.filter(([, v]) => !v)) must(await db.from('ticks').delete().match(split(k)));
      const now = read<Outbox>(OUTBOX) ?? {};
      for (const [k, v] of all) if (now[k] === v) delete now[k];
      write(OUTBOX, now);
    }
  })().finally(() => { sending = null; }));
}

export async function load(session: Session): Promise<Data> {
  const old = cached();
  if (old && old.user !== session.user.id) forget();
  await flush().catch(() => {});
  let profile = must(await db.from('profiles').select(PROFILE).maybeSingle()) as Profile | null;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos';
  if (!profile) profile = must(await db.from('profiles').upsert({ user_id: session.user.id, tz }).select(PROFILE).single()) as Profile;
  else if (profile.tz !== tz) { await db.from('profiles').update({ tz }).eq('user_id', session.user.id); profile.tz = tz; }
  const ticks: Ticks = {};
  for (let from = 0; ; from += 1000) {
    const rows = must(await db.from('ticks').select('date,i,read_on').order('date').order('i').range(from, from + 999)) as { date: Day; i: number; read_on: Day }[];
    for (const r of rows) ticks[key(r.date, r.i)] = r.read_on;
    if (rows.length < 1000) break;
  }
  for (const [k, v] of Object.entries(read<Outbox>(OUTBOX) ?? {})) { if (v) ticks[k] = v; else delete ticks[k]; }
  const reminders = (must(await db.from('reminders').select('at').order('at')) as { at: string }[]).map((r) => r.at.slice(0, 5));
  // Only decides whether the page is shown. The database checks again on every admin request.
  const role = await db.rpc('is_admin'), admin = role.error ? !!old && old.user === session.user.id && !!old.admin : role.data === true;
  const { start_date: a, end_date: z } = profile;
  const same = old && old.user === session.user.id && old.profile.start_date === a && old.profile.end_date === z && old.plan.length;
  const plan = a && z ? (same ? old.plan : await planFor(a, z)) : [];
  return { user: session.user.id, email: session.user.email ?? '', admin, profile, plan, ticks, reminders };
}

export async function startPlan(start: Day, end: Day) {
  await flush().catch(() => {});
  localStorage.removeItem(OUTBOX);
  const plan = await planFor(start, end);
  must(await db.rpc('start_plan', { p_start: start, p_end: end, p_days: plan.map((d) => ({ date: d.date, summary: summary(d.readings), readings: d.readings.length, minutes: minutes(d.readings) })) }));
  return plan;
}
export const saveProfile = async (user: string, p: Partial<Profile>) => { must(await db.from('profiles').update(p).eq('user_id', user)); };
export const addReminders = async (at: string[]) => { must(await db.from('reminders').upsert(at.map((x) => ({ at: x })), { onConflict: 'user_id,at', ignoreDuplicates: true })); };
export const removeReminder = async (at: string) => { must(await db.from('reminders').delete().eq('at', at)); };
export const deleteAccount = async () => { must(await db.rpc('delete_account')); };

/** One reader as admins see them. The counts are readings; "due" ones were planned for before today. */
export interface Account {
  id: string; email: string; name: string | null; joined: string; starts: Day | null; admin: boolean;
  total: number; due: number; done: number; done_due: number; last_read: Day | null; reminders: number; notifications: boolean;
}
export const accounts = async () => must(await db.rpc('admin_accounts')) as Account[];
export const setAdmin = async (user: string, admin: boolean) => { must(await db.rpc('admin_set', { p_user: user, p_admin: admin })); };
export const removeAccount = async (user: string) => { must(await db.rpc('admin_remove', { p_user: user })); };

const books = new Map<string, Promise<[number, string][][]>>();
export function book(version: string, name: string) {
  const url = `/bible/${version}/${encodeURIComponent(name)}.json`;
  let b = books.get(url);
  if (!b) {
    b = fetch(url).then((r) => { if (!r.ok) throw new Error('missing'); return r.json(); });
    b.catch(() => books.delete(url));
    books.set(url, b);
  }
  return b;
}
