import { useState } from 'preact/hooks';
import { db, signInFailed, saveProfile, startPlan, addReminders, type Data, type Profile } from './data.ts';
import { LAUNCH, YEAR_END, TOTAL_CHAPTERS, paceMinutes, readingDays, yearFrom } from './lib/plan.ts';
import { fullDate, longDate, type Day } from './lib/dates.ts';
import { AddToHome } from './home.tsx';
import { Google, OpenBible, Problem, Segments, useAction } from './parts.tsx';

export function Welcome() {
  const { busy, error, run } = useAction(!signInFailed ? '' : signInFailed === 'stopped' ? 'You’re not signed in yet. Try again.' : 'Google sign-in didn’t finish. Try again in a few minutes.');
  const google = () => run(async () => { const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/', queryParams: { prompt: 'select_account' } } }); if (error) throw error; });
  return (
    <main class="welcome">
      <strong>Bible 365</strong>
      <OpenBible part={0} title="An open Bible, ready to start" />
      <h1>Finish the Bible in 2027</h1>
      <p>A few chapters a day, with reminders at the times you choose. You start on 1 January and finish by 31 December.</p>
      <div class="stack bottom">
        <AddToHome />
        <Problem>{error}</Problem>
        <button class="btn google" disabled={busy} onClick={google}><Google />Continue with Google</button>
        <p class="hint">We keep your name, photo and email from Google, your plan, what you’ve ticked off and your reminder times, only to run the app. You can delete it all in Settings.</p>
        <a class="privacy" href="/privacy.html">Privacy policy</a>
      </div>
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
