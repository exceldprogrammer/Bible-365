import { addDays, diffDays, isSunday, monthName, monthOf, type Day } from './lib/dates.ts';
import type { Data } from './data.ts';
import { TOTAL_CHAPTERS } from './lib/plan.ts';
import { chaptersRead, dayState, streaks, type DayState } from './lib/progress.ts';
import { OpenBible } from './parts.tsx';

const NAMES: [DayState, string][] = [['read', 'Read'], ['late', 'Caught up'], ['today', 'Today'], ['missed', 'Missed'], ['free', 'Free day used'], ['sunday', 'Sunday'], ['todo', 'To come']];
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function Year({ data, today }: { data: Data; today: Day }) {
  const { plan, ticks } = data, start = data.profile.start_date!, end = data.profile.end_date!;
  const n = chaptersRead(plan, ticks), s = streaks(plan, ticks, today), by = new Map(plan.map((d) => [d.date, d]));
  const length = diffDays(start, end) + 1, day = Math.min(length, diffDays(start, today) + 1);
  const months: Day[] = [];
  for (let m = `${monthOf(start)}-01`; m <= end; m = `${monthOf(addDays(m, 32))}-01`) months.push(m);
  const pct = n === TOTAL_CHAPTERS ? 100 : Math.floor((n / TOTAL_CHAPTERS) * 100);
  return (
    <main class="year">
      <header class="hero">
        <h1>{pct}% read</h1>
        <p>{n.toLocaleString('en-GB')} of 1,189 chapters{day > 0 ? `, on day ${day} of ${length}` : ''}</p>
        <OpenBible part={n / TOTAL_CHAPTERS} title={`An open Bible, ${n} of 1,189 chapters read`} />
      </header>
      <dl class="stats"><div><dt>Streak now</dt><dd>{days(s.now)}</dd></div><div><dt>Longest</dt><dd>{days(s.longest)}</dd></div><div><dt>Free day</dt><dd>{s.freeUsed ? 'Used' : '1 left'}</dd></div></dl>
      <section class="pad">
        <ul class="key">{NAMES.map(([k, l]) => <li key={k}><i class={k} />{l}</li>)}</ul>
        <div class="months">{months.map((m) => {
          const lead = new Date(m + 'T00:00:00Z').getUTCDay(), count = diffDays(m, `${monthOf(addDays(m, 32))}-01`);
          return (
            <section key={m}><h2>{monthName(m)}</h2><div class="grid">
              {Array.from({ length: lead }, (_, i) => <i key={`x${i}`} />)}
              {Array.from({ length: count }, (_, i) => {
                const d = addDays(m, i);
                if (d < start || d > end) return <i key={d} class="none" />;
                const k = dayState(d, by.get(d), ticks, today, s.free);
                return <i key={d} class={isSunday(d) && k !== 'today' ? 'sunday' : k} title={`${i + 1} ${monthName(m)}: ${NAMES.find((x) => x[0] === k)![1]}`} />;
              })}
            </div></section>
          );
        })}</div>
      </section>
    </main>
  );
}
