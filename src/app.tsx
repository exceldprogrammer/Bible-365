import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { cached, db, flush, fromResetLink, forget, load, queueTicks, remember, saveProfile, type Data, type Profile } from './data.ts';
import { localToday, diffDays, type Day } from './lib/dates.ts';
import { chapterName, label } from './lib/plan.ts';
import { beside, type Place } from './lib/books.ts';
import { Admin } from './admin.tsx';
import { Browse, lastPlace, rememberPlace } from './browse.tsx';
import { catchUpItems, key, type Item } from './lib/progress.ts';
import { NewPassword, Setup, Welcome } from './onboarding.tsx';
import { Reminders } from './reminders.tsx';
import { Today, todayItems } from './today.tsx';
import { Year } from './year.tsx';
import { Reader } from './reader.tsx';
import { pushState, turnOn } from './push.ts';

type Tab = 'today' | 'bible' | 'year' | 'settings' | 'admin';
const TABS: [Tab, string][] = [['today', 'Today'], ['bible', 'Bible'], ['year', 'Year'], ['settings', 'Settings']];

function useToday() {
  const [day, setDay] = useState(localToday);
  useEffect(() => {
    const check = () => setDay(localToday());
    const t = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);
  return day;
}
function useWide() {
  const q = useMemo(() => matchMedia('(min-width: 900px)'), []), [wide, setWide] = useState(q.matches);
  useEffect(() => { const f = () => setWide(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return wide;
}

export function App() {
  const today = useToday();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [data, setData] = useState<Data | null>(cached), [failed, setFailed] = useState(false), [onboarding, setOnboarding] = useState(false), [resetting, setResetting] = useState(fromResetLink);
  const user = session?.user.id;

  useEffect(() => {
    const { data: l } = db.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') { forget(); setData(null); setOnboarding(false); }
      setSession(s);
    });
    return () => l.subscription.unsubscribe();
  }, []);
  const refresh = () => {
    if (!session) return;
    setFailed(false);
    load(session).then((d) => { remember(d); setData(d); }, async (e) => {
      console.error(e); setFailed(true);
      // An admin may have deleted this account, and its saved copy would otherwise look as if it still worked.
      const { error } = await db.auth.getUser();
      if (error?.code === 'user_not_found') await db.auth.signOut({ scope: 'local' });
    });
  };
  useEffect(() => {
    if (!user) return;
    refresh();
    // Keeps this browser linked to whoever is signed in.
    pushState().then(async (s) => { if (s === 'on') await turnOn(); }).catch(() => {});
    const back = () => { if (document.visibilityState === 'visible') refresh(); };
    addEventListener('online', refresh);
    document.addEventListener('visibilitychange', back);
    return () => { removeEventListener('online', refresh); document.removeEventListener('visibilitychange', back); };
  }, [user]);

  const change = (p: Partial<Data>) => setData((d) => { if (!d) return d; const n = { ...d, ...p }; remember(n); return n; });
  if (session === undefined && !data) return <div class="splash" />;
  // Without a connection an expired session can't be renewed, so the saved copy keeps working until there is one.
  if (!session && !(data && !navigator.onLine)) return session === undefined ? <div class="splash" /> : <Welcome />;
  if (resetting && session) return <main class="page"><h1>Choose a new password</h1><p class="soft">For {session.user.email}</p><NewPassword email={session.user.email ?? ''} done={() => setResetting(false)} /></main>;
  if (!data || (user && data.user !== user)) return <div class="splash">{failed && <p>We couldn’t reach Bible 365. <button class="link" onClick={refresh}>Try again</button></p>}</div>;
  if (!data.plan.length) return <Setup data={data} today={today} done={(d) => { remember(d); setData(d); setOnboarding(true); }} />;
  if (onboarding) return <div class="narrow"><Reminders data={data} change={change} today={today} onboarding finish={() => setOnboarding(false)} /></div>;
  return <Main data={data} change={change} today={today} />;
}

function Main({ data, change, today }: { data: Data; change: (p: Partial<Data>) => void; today: Day }) {
  const wide = useWide(), [tab, setTab] = useState<Tab>('today'), [at, setAt] = useState<{ date: Day; i: number } | null>(null);
  const [unsaved, setUnsaved] = useState(false), [place, setPlace] = useState<Place | null>(null);
  const { plan, ticks, profile } = data;
  const items = [...todayItems(data, today), ...catchUpItems(plan, ticks, today, profile.catch_up)];
  const find = (a: typeof at) => a && items.find((x) => x.date === a.date && x.i === a.i);
  const inApp = profile.reads_in === 'app';
  const current: Item | undefined = find(at) ?? (wide && inApp ? items.find((x) => !x.done) ?? items[0] : undefined);
  const reading = inApp && !!current && (wide || (!!at && tab === 'today'));

  // The phone's back button closes a chapter instead of leaving the app.
  const inHistory = useRef(false);
  useEffect(() => { const f = () => { inHistory.current = false; setAt(null); setPlace(null); }; addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const enter = () => { if (!wide && !inHistory.current) { history.pushState({ reading: true }, ''); inHistory.current = true; } };
  const open = (x: Item) => { enter(); setAt({ date: x.date, i: x.i }); };
  const close = () => { if (inHistory.current) history.back(); else { setAt(null); setPlace(null); } };
  const visit = (p: Place) => { enter(); setTab('bible'); setPlace({ b: p.b, c: p.c }); rememberPlace(p); };

  const mark = (c: Record<string, Day | null>) => {
    const next = { ...ticks };
    for (const [k, v] of Object.entries(c)) if (v) next[k] = v; else delete next[k];
    change({ ticks: next });
    queueTicks(c).then(() => setUnsaved(false), () => setUnsaved(true));
  };
  useEffect(() => { if (!unsaved) return; const t = setInterval(() => flush().then(() => setUnsaved(false), () => {}), 20_000); return () => clearInterval(t); }, [unsaved]);
  const saving = (p: Partial<Profile>) => { change({ profile: { ...profile, ...p } }); saveProfile(data.user, p).catch(console.error); };

  const index = current ? items.indexOf(current) : -1;
  const after = current && ([...items.slice(index + 1), ...items.slice(0, index)].find((x) => !x.done));
  const planned = plan.some((d) => d.date === today);
  const finish = () => {
    if (!current) return;
    if (!current.done) mark({ [key(current.date, current.i)]: today });
    if (after) setAt({ date: after.date, i: after.i }); else if (!wide) close();
  };
  const finishLabel = after ? `Done, next is ${label(after.r)}` : current?.done && wide ? 'All done for today' : planned ? `Finish day ${diffDays(plan[0].date, today) + 1}` : 'Finish catching up';
  const swap = () => saving({ version: profile.version === 'KJV' ? 'WEB' : 'KJV' });
  const spot = tab === 'bible' ? place ?? (wide ? lastPlace() ?? { b: 'Genesis', c: 1 } : null) : null, later = spot && beside(spot, 1), earlier = spot && beside(spot, -1);
  const reader = spot ? <Reader r={{ ...spot, end: true, w: 0 }} position="" version={profile.version} swap={swap} close={close} previous={earlier ? () => visit(earlier) : undefined} finish={() => (later ? visit(later) : close())} finishLabel={later ? `Next: ${chapterName(later)}` : 'Close'} />
    : tab !== 'bible' && reading && current && <Reader r={current.r} position={`${index + 1} of ${items.length}`} version={profile.version} swap={swap} close={close} finish={finish} finishLabel={finishLabel} />;
  if (reader && !wide) return <div class="phone">{reader}</div>;
  return (
    <div class={wide ? 'wide' : 'phone'}>
      <div class="side">
        <div class="scroll" key={tab}>
          {tab === 'today' && <Today data={data} today={today} items={items} current={wide ? current : undefined} open={open} mark={mark} catchUp={(m) => saving({ catch_up: m, catch_up_on: today })} readsIn={(v) => saving({ reads_in: v })} browse={visit} />}
          {tab === 'bible' && <Browse current={wide ? spot : null} open={visit} />}
          {tab === 'year' && <Year data={data} today={today} />}
          {tab === 'admin' && data.admin && <Admin user={data.user} />}
          {tab === 'settings' && <Reminders data={data} change={change} today={today} />}
        </div>
        {unsaved && <p class="offline" role="status">Saved on this device. We’ll sync it when you’re back online.</p>}
        <nav aria-label="Main">{(data.admin ? [...TABS, ['admin', 'Admin'] as [Tab, string]] : TABS).map(([k, l]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}</button>)}</nav>
      </div>
      {wide && (reader || <div class="blank"><p>{!items.length ? 'Your next chapter will open here.' : 'You’re reading in your own Bible. Tick each chapter off as you finish it.'}</p></div>)}
    </div>
  );
}
