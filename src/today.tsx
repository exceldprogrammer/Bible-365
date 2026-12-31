import { useState } from 'preact/hooks';
import type { Data } from './data.ts';
import { diffDays, fullDate, isSunday, longDate, monthName, weekday, type Day } from './lib/dates.ts';
import type { Place } from './lib/books.ts';
import { TOTAL_CHAPTERS, chapterName, minutes, summary, label } from './lib/plan.ts';
import { behind, chaptersRead, complete, itemsOf, key, streaks, yesterday, type CatchUp, type Item, type Ticks } from './lib/progress.ts';
import { AddToHome } from './home.tsx';
import { OpenBible, Ribbon, Rows, Segments } from './parts.tsx';

export interface TodayProps {
  data: Data; today: Day; items: Item[]; current?: Item;
  open: (x: Item) => void; mark: (c: Record<string, Day | null>) => void; catchUp: (m: CatchUp) => void; readsIn: (v: 'app' | 'own') => void; browse: (p: Place) => void;
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function Today({ data, today, items, current, open, mark, catchUp, readsIn, browse }: TodayProps) {
  const [marked, setMarked] = useState<{ date: Day; keys: string[] } | null>(null);
  const { plan, ticks, profile } = data, now = plan.find((d) => d.date === today), last = plan[plan.length - 1];
  const n = chaptersRead(plan, ticks), s = streaks(plan, ticks, today), left = items.filter((x) => !x.done), late = behind(plan, ticks, today);
  const own = profile.reads_in === 'own', before = today < plan[0].date, over = today > last.date, sunday = !before && !over && isSunday(today);
  const finished = n === TOTAL_CHAPTERS, dayNo = diffDays(plan[0].date, today) + 1, next = plan.find((d) => d.date > today);
  const tick = (x: Item) => mark({ [key(x.date, x.i)]: x.done ? null : today });

  let title = `Day ${dayNo}`, line = left.length ? `${left.length} to read, about ${minutes(left.map((x) => x.r))} minutes` : 'All done for today';
  if (finished) { title = 'Finished'; line = 'You’ve read the whole Bible.'; }
  else if (before) { title = diffDays(today, plan[0].date) === 1 ? 'Tomorrow' : longDate(plan[0].date); line = `Your first reading is on ${fullDate(plan[0].date)}.`; }
  else if (sunday || over) {
    title = sunday ? 'Sunday' : 'Nearly there';
    line = left.length ? `Nothing new today. ${left.length} to catch up on, about ${minutes(left.map((x) => x.r))} minutes` : 'Nothing new today. You’re up to date.';
  }

  // Yesterday can still be marked as read. Older days can only be caught up on.
  const y = yesterday(plan, ticks, today), newest = late[late.length - 1]?.date;
  const asked = !!profile.catch_up && !!profile.catch_up_on && newest < profile.catch_up_on;
  const show = !!newest && !over && (sunday ? !!y : !asked);
  const markYesterday = () => {
    if (!y) return;
    const keys = y.readings.map((_, i) => key(y.date, i)).filter((k) => !(k in ticks));
    mark(Object.fromEntries(keys.map((k) => [k, y.date])));
    setMarked({ date: y.date, keys });
  };
  const missed = [...new Set(late.map((x) => x.date))];
  const card = show && (() => {
    const month = monthName(today), name = y && weekday(y.date);
    let text = '';
    if (y) {
      const as: Ticks = { ...ticks };
      y.readings.forEach((_, i) => { const k = key(y.date, i); if (!(k in as)) as[k] = y.date; });
      const kept = streaks(plan, as, today).now;
      text = s.freeUsed === y.date ? `If you read it, mark it now. If not, ${month}’s free day keeps your streak going.`
        : kept > s.now ? `If you read on ${name}, mark it now and keep your ${kept}-day streak. If not, a new streak starts today.` : 'If you read it, mark it now.';
    } else text = s.freeUsed && missed.includes(s.freeUsed) && s.now ? `${month}’s free day covered it, so your streak is safe.` : 'You can still finish on time.';
    if (!sunday) text += ` You have ${plural(late.length, 'reading')} to catch up on, about ${minutes(late.map((x) => x.r))} minutes.`;
    return (
      <section class="missed">
        <h2>{y && missed.length === 1 ? `${name} isn’t ticked off` : missed.length === 1 ? `You missed ${weekday(missed[0])}` : `You missed ${plural(missed.length, 'day')}`}</h2>
        <p>{text}</p>
        {y && <button class="btn red" onClick={markYesterday}>I read on {name}</button>}
        {!sunday && <><button class={y ? 'btn white' : 'btn red'} onClick={() => catchUp('sunday')}>Catch up on Sunday</button>
          <div class="pair"><button class="btn white" onClick={() => catchUp('now')}>Read them now</button><button class="btn bare" onClick={() => catchUp('daily')}>Add one a day</button></div></>}
      </section>
    );
  })();

  const doneToday = now ? complete(now, ticks) : false;
  return (
    <main class="today">
      <header class="hero">
        <div class="top"><span>{fullDate(today)}</span><span>{n.toLocaleString('en-GB')} of 1,189</span></div>
        <h1>{title}</h1><p>{line}</p>
        <OpenBible part={n / TOTAL_CHAPTERS} title={`An open Bible, ${n} of 1,189 chapters read`} />
      </header>
      {!before && <div class="streak"><Ribbon /><b>{s.now ? `${s.now}-day streak` : 'Start a streak'}</b><span>{s.freeUsed ? `Free day used on ${longDate(s.freeUsed)}` : '1 free day left this month'}</span></div>}
      <section class="pad">
        <AddToHome dismiss signedIn />
        {marked && ticks[marked.keys[0]] === marked.date && <section class="missed" role="status"><h2>{weekday(marked.date)} is marked as read</h2><p>Your streak is now {plural(s.now, 'day')}{s.freeUsed ? '.' : ', and you still have your free day for this month.'}</p><button class="link" onClick={() => { mark(Object.fromEntries(marked.keys.map((k) => [k, null]))); setMarked(null); }}>Undo</button></section>}
        {card}
        {before && <div class="missed"><h2>{summary(plan[0].readings)}</h2><p>That’s day 1, about {minutes(plan[0].readings)} minutes. Your reminders start that day.</p>{!own && <button class="btn red" onClick={() => browse(plan[0].readings[0])}>Open {chapterName(plan[0].readings[0])} now</button>}</div>}
        <Rows items={items} current={current} tick={tick} open={(x) => (own ? tick(x) : open(x))} />
        {!!items.length && !left.length && !finished && <section class="finished" role="status"><h2>{now ? `Day ${dayNo} is done` : 'All caught up'}</h2><p>{doneToday && (s.now === 1 ? 'Your streak has started. ' : `That’s ${s.now} days in a row. `)}No more reminders today.</p>{next && <p>Next, on {weekday(next.date)}: {summary(next.readings)}</p>}</section>}
        {!!left.length && (own
          ? <button class="btn red" onClick={() => mark(Object.fromEntries(left.map((x) => [key(x.date, x.i), today])))}>{left.length > 1 ? `I’ve read all ${left.length}` : `I’ve read ${label(left[0].r)}`}</button>
          : <button class="btn red" onClick={() => open(left[0])}>Read {label(left[0].r)}</button>)}
        {!finished && <><h2 class="ask">Where are you reading today?</h2><Segments name="Where you read" value={profile.reads_in} pick={readsIn} options={[['app', 'In the app'], ['own', 'My own Bible']]} /></>}
      </section>
    </main>
  );
}
export const todayItems = (data: Data, today: Day) => { const d = data.plan.find((x) => x.date === today); return d ? itemsOf(d, data.ticks) : []; };
