import { useEffect, useState } from 'preact/hooks';
import { badResetLink, db, signInFailed, ways, saveProfile, startPlan, addReminders, type Data, type Profile } from './data.ts';
import { LAUNCH, YEAR_END, TOTAL_CHAPTERS, paceMinutes, readingDays, yearFrom } from './lib/plan.ts';
import { fullDate, longDate, type Day } from './lib/dates.ts';
import { RESET_BY_EMAIL } from './config.ts';
import { Google, OpenBible, PasswordField, Problem, Segments, useAction } from './parts.tsx';

const ERRORS: [RegExp, string][] = [
  [/already (been )?registered|already exists/i, 'There’s already an account with that email. Sign in instead.'],
  [/invalid login/i, 'That email and password don’t match. Check both and try again.'],
  [/password.*(least|weak|short)|weak/i, 'Choose a longer password, with at least 8 characters.'],
  [/invalid.*email|email.*invalid|validate email/i, 'That email address doesn’t look right.'],
  [/different from the old|same.*password/i, 'That’s already your password. You can keep using it.'],
  [/current password|reauthenticat/i, 'Sign out and sign in again, then change your password.'],
  [/rate limit|too many|security purposes/i, 'Too many tries. Wait a few minutes and try again.'],
];

const say = (error: Error) => ERRORS.find(([r]) => r.test(error.message))?.[1] ?? 'That didn’t work. Check your connection and try again.';

/** Sets a new password for whoever is signed in. */
export function NewPassword({ email, done }: { email: string; done: () => void }) {
  const [password, setPassword] = useState(''), { busy, error, run, setError } = useAction();
  const submit = (e: Event) => {
    e.preventDefault();
    if (password.length < 8) return setError('Choose a longer password, with at least 8 characters.');
    run(async () => { const { error } = await db.auth.updateUser({ password }); if (error) setTimeout(() => setError(say(error))); else done(); });
  };
  return (
    <form class="stack" onSubmit={submit}>
      <input type="email" autocomplete="username" value={email} readOnly hidden />
      <PasswordField label="New password" value={password} set={setPassword} fresh />
      <Problem>{error}</Problem>
      <button class="btn red" disabled={busy}>Save new password</button>
    </form>
  );
}

export function Welcome() {
  const [form, setForm] = useState<'none' | 'up' | 'in' | 'forgot' | 'sent'>(badResetLink ? 'in' : 'none'), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const { busy, error, run, setError } = useAction(badResetLink ? 'That link has expired or was already used. Ask for a new one.' : signInFailed ? 'You’re not signed in yet. Try again.' : '');
  const [way, setWay] = useState<{ google: boolean; email: boolean } | null>(null), [tries, setTries] = useState(0);
  useEffect(() => { ways().then(setWay, () => { const t = setTimeout(() => setTries(tries + 1), 3000); return () => clearTimeout(t); }); }, [tries]);
  const google = () => run(async () => { const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/', queryParams: { prompt: 'select_account' } } }); if (error) throw error; });
  const submit = (e: Event) => {
    e.preventDefault();
    if (form === 'up' && password.length < 8) return setError('Choose a longer password, with at least 8 characters.');
    run(async () => {
      if (form === 'forgot') {
        const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + '/' });
        if (error) setTimeout(() => setError(say(error))); else setForm('sent');
        return;
      }
      const who = { email: email.trim(), password };
      const { data, error } = form === 'up' ? await db.auth.signUp(who) : await db.auth.signInWithPassword(who);
      if (error) return setTimeout(() => setError(say(error)));
      if (!data.session) setTimeout(() => setError('Check your email for a link to finish creating your account.'));
    });
  };
  const swap = (f: 'up' | 'in' | 'forgot') => { setForm(f); setError(''); };
  return (
    <main class="welcome">
      <strong>Bible 365</strong>
      {form === 'none' && <OpenBible part={0} title="An open Bible, ready to start" />}
      <h1>{form === 'forgot' ? 'Forgot your password?' : form === 'sent' ? 'Check your email' : 'Finish the Bible in 2027'}</h1>
      {form === 'none' ? (
        <>
          <p>A few chapters a day, with reminders at the times you choose. You start on 1 January and finish by 31 December.</p>
          <div class="stack bottom">
            <Problem>{error}</Problem>
            {!way && tries > 0 && <p role="status">We can’t reach Bible 365. Trying again.</p>}
            {way?.google && <button class="btn google" disabled={busy} onClick={google}><Google />Continue with Google</button>}
            {way?.google && <p class="hint">We keep your name, photo and email from Google, your plan, what you’ve ticked off and your reminder times, only to run the app. You can delete it all in Settings.</p>}
            {way?.email && !way.google && <button class="btn yellow" onClick={() => swap('up')}>Create an account</button>}
            {way?.email && <button class={way.google ? 'link' : 'btn deep'} onClick={() => swap('in')}>{way.google ? 'Sign in with a password instead' : 'I already have one'}</button>}
            <a class="privacy" href="/privacy.html">Privacy policy</a>
          </div>
        </>
      ) : form === 'sent' ? (
        <>
          <p>If there’s an account for {email.trim()}, we’ve sent it a link to choose a new password. It can take a few minutes, and it may land in spam.</p>
          <div class="stack bottom"><button class="btn yellow" onClick={() => swap('in')}>Back to sign in</button></div>
        </>
      ) : form === 'forgot' ? (
        <form class="stack" onSubmit={submit}>
          <label>Email<input type="email" name="email" autocomplete="email" required value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></label>
          <Problem>{error}</Problem>
          <button class="btn yellow" disabled={busy}>Email me a link</button>
          <button type="button" class="btn deep" onClick={() => swap('in')}>Back to sign in</button>
        </form>
      ) : (
        <form class="stack" onSubmit={submit}>
          <label>Email<input type="email" name="email" autocomplete="email" required value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></label>
          <PasswordField label="Password" value={password} set={setPassword} fresh={form === 'up'} />
          {form === 'up' && <p class="hint">At least 8 characters.{!RESET_BY_EMAIL && ' We can’t reset forgotten passwords yet, so keep it somewhere safe.'}</p>}
          <Problem>{error}</Problem>
          <button class="btn yellow" disabled={busy}>{form === 'up' ? 'Create my account' : 'Sign in'}</button>
          {form === 'in' && RESET_BY_EMAIL && <button type="button" class="link" onClick={() => swap('forgot')}>Forgot your password?</button>}
          <button type="button" class="btn deep" onClick={() => swap(form === 'up' ? 'in' : 'up')}>{form === 'up' ? 'I already have an account' : 'Create an account instead'}</button>
          <p class="hint">We keep your email, your plan, what you’ve ticked off and your reminder times, only to run the app. You can delete it all in Settings.</p>
        </form>
      )}
    </main>
  );
}

export function Setup({ data, today, done }: { data: Data; today: Day; done: (d: Data) => void }) {
  const first = today > LAUNCH ? today : LAUNCH;
  const [readsIn, setReadsIn] = useState<Profile['reads_in']>(data.profile.reads_in), [start, setStart] = useState(first);
  const [finish, setFinish] = useState<'dec' | 'year' | null>(null);
  const { busy, error, run } = useAction();
  const decPossible = start < YEAR_END && paceMinutes(start, YEAR_END) <= 45;
  const choice = !decPossible ? 'year' : finish ?? (paceMinutes(start, YEAR_END) <= 20 ? 'dec' : 'year');
  const end = choice === 'dec' ? YEAR_END : yearFrom(start);
  const each = Math.round(TOTAL_CHAPTERS / readingDays(start, end).length);
  const save = () => run(async () => {
    const plan = await startPlan(start, end);
    await saveProfile(data.user, { reads_in: readsIn });
    if (!data.reminders.length) await addReminders(['06:30', '12:30', '18:00', '21:00']);
    done({ ...data, plan, ticks: {}, reminders: data.reminders.length ? data.reminders : ['06:30', '12:30', '18:00', '21:00'], profile: { ...data.profile, reads_in: readsIn, start_date: start, end_date: end, catch_up: null, catch_up_on: null } });
  });
  const card = (v: Profile['reads_in'], title: string, text: string) => <button class="choice" aria-pressed={readsIn === v} onClick={() => setReadsIn(v)}><b>{title}</b>{text}</button>;
  return (
    <main class="page setup">
      <h1>How will you read?</h1>
      <div class="stack">
        {card('app', 'In the app', 'Open each chapter here, in the King James or World English Bible.')}
        {card('own', 'In my own Bible', 'See which chapters to read, then tick them off here.')}
      </div>
      <label class="big" for="start">When do you start?</label>
      <input id="start" type="date" min={first} max="2027-12-31" value={start} onChange={(e) => { const v = e.currentTarget.value; if (v >= first && v <= '2027-12-31') setStart(v); else e.currentTarget.value = start; }} />
      {start > '2027-01-31' && decPossible && <Segments name="Finish" value={choice} pick={setFinish} options={[['dec', 'By 31 December'], ['year', 'In a full year']]} />}
      <p class="soft">Starting {fullDate(start)}, you’ll read about {each} chapters a day, Monday to Saturday. That’s about {paceMinutes(start, end)} minutes. Sundays are free, and you finish by {longDate(end)}{end > YEAR_END ? ' 2028' : ''}.</p>
      <Problem>{error}</Problem>
      <button class="btn red bottom" disabled={busy} onClick={save}>{busy ? 'Making your plan' : 'Next: reminders'}</button>
    </main>
  );
}
