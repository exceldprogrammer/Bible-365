import { useEffect, useState } from 'preact/hooks';
import { addReminders, deleteAccount, removeReminder, saveProfile, db, forget, type Data, type Profile } from './data.ts';
import { pushState, turnOff, turnOn, type PushState } from './push.ts';
import { setTheme, theme } from './theme.ts';
import { minutes, summary } from './lib/plan.ts';
import { diffDays, type Day } from './lib/dates.ts';
import { NewPassword } from './onboarding.tsx';
import { Problem, Segments, TimeField, useAction } from './parts.tsx';

const SPARE = ['09:00', '15:00', '20:00', '22:00', '07:30', '13:30', '17:00', '10:30', '19:00', '08:15'];

export function Reminders({ data, change, today, onboarding, finish }: { data: Data; change: (d: Partial<Data>) => void; today: Day; onboarding?: boolean; finish?: () => void }) {
  const [push, setPush] = useState<PushState | null>(null);
  const { busy, error, run } = useAction(), [password, setPassword] = useState<'' | 'edit' | 'saved'>(''), [shade, setShade] = useState(theme);
  useEffect(() => { pushState().then(setPush); }, []);
  const times = data.reminders, next = data.plan.find((d) => d.date >= today) ?? data.plan[0];
  const set = (reminders: string[]) => change({ reminders: [...new Set(reminders)].sort() });
  const add = () => {
    const t = SPARE.find((x) => !times.includes(x)) ?? Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`).find((x) => !times.includes(x));
    if (t) run(async () => { await addReminders([t]); set([...times, t]); });
  };
  const move = (from: string, to: string) => run(async () => { await addReminders([to]); await removeReminder(from); set([...times.filter((x) => x !== from), to]); });
  const drop = (t: string) => run(async () => { await removeReminder(t); set(times.filter((x) => x !== t)); });
  const enable = () => run(async () => { const s = await turnOn(); setPush(s); if (s === 'on') finish?.(); }, 'We couldn’t turn on notifications in this browser. Try again, or use Chrome.');
  const profile = (p: Partial<Profile>) => run(async () => { await saveProfile(data.user, p); change({ profile: { ...data.profile, ...p } }); });
  const signOut = () => run(async () => { await turnOff().catch(() => {}); await db.auth.signOut({ scope: 'local' }); forget(); });
  const remove = () => {
    if (!confirm('Delete your account, your plan and everything you’ve ticked off? This can’t be undone.')) return;
    run(async () => { await turnOff().catch(() => {}); await deleteAccount(); await db.auth.signOut({ scope: 'local' }); forget(); });
  };
  return (
    <main class="reminders">
      <header class="hero">
        <h1>{onboarding ? 'When should we remind you?' : 'Settings'}</h1>
        <p>Add as many {onboarding ? '' : 'reminders '}as you like. Once you finish the day’s reading, the rest stay quiet.</p>
        {next && <div class="notice"><span aria-hidden="true">365</span><p><b>Day {diffDays(data.plan[0].date, next.date) + 1} is ready</b>{summary(next.readings)}. About {minutes(next.readings)} minutes.</p></div>}
      </header>
      <section class="pad">
        <ul class="times">{times.map((t) => <li key={t}><TimeField name={`Reminder at ${t}`} value={t} save={(v) => move(t, v)} /><button class="link" aria-label={`Remove the ${t} reminder`} onClick={() => drop(t)}>Remove</button></li>)}</ul>
        {!times.length && <p>No reminders yet. Add one below.</p>}
        <Problem>{error}</Problem>
        <div class="stack">
          <button class="btn plain" disabled={busy} onClick={add}>Add another reminder</button>
          {push === 'ask' && <button class="btn red" disabled={busy} onClick={enable}>Turn on notifications</button>}
          {push === 'on' && <p class="good">Notifications are on for this device.</p>}
          {push === 'denied' && <p class="card">Notifications are blocked for Bible 365. Allow them in your browser’s site settings, then open this page again.</p>}
          {push === 'unsupported' && <p class="card">This browser can’t show notifications. On Android or a computer, open Bible 365 in Chrome.</p>}
          {push === 'install' && <p class="card"><b>On iPhone and iPad, add Bible 365 to your home screen first.</b> In Safari, tap Share, then Add to Home Screen. Open Bible 365 from there, sign in, and turn on notifications.</p>}
          {onboarding && push !== null && <button class={push === 'ask' ? 'btn quiet' : 'btn red'} onClick={finish}>{push === 'ask' ? 'Not now' : 'Continue'}</button>}
        </div>
        {!onboarding && (
          <>
            <h2>Reading</h2>
            <Segments name="Where you read" value={data.profile.reads_in} pick={(v) => profile({ reads_in: v })} options={[['app', 'In the app'], ['own', 'My own Bible']]} />
            <h2>Light or dark</h2>
            <Segments name="Light or dark" value={shade} pick={(v) => { setTheme(v); setShade(v); }} options={[['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]} />
            <h2>Your account</h2>
            <p class="soft">Signed in as {data.email}</p>
            {password === 'edit' && <NewPassword email={data.email} done={() => setPassword('saved')} />}
            {password === 'saved' && <p class="good" role="status">Your new password is saved.</p>}
            <div class="stack">{password !== 'edit' && <button class="btn plain" onClick={() => setPassword('edit')}>Change password</button>}<button class="btn plain" disabled={busy} onClick={signOut}>Sign out</button><button class="btn quiet" disabled={busy} onClick={remove}>Delete my account</button></div>
            <p class="soft"><a href="/privacy.html">Privacy policy</a></p>
          </>
        )}
      </section>
    </main>
  );
}
