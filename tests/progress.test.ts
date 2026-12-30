import test from 'node:test';
import assert from 'node:assert/strict';
import { streaks, yesterday, catchUpItems, behind, dayState, key, type Ticks } from '../src/lib/progress.ts';
import { readingDays, type PlanDay } from '../src/lib/plan.ts';
const plan: PlanDay[] = readingDays('2027-01-01', '2027-03-31').map((date) => ({ date, readings: [{ b: 'X', c: 1, end: true, w: 1 }, { b: 'Y', c: 1, end: true, w: 1 }] }));
const read = (until: string, skip: string[] = []): Ticks => {
  const t: Ticks = {};
  for (const d of plan) if (d.date <= until && !skip.includes(d.date)) d.readings.forEach((_, i) => (t[key(d.date, i)] = d.date));
  return t;
};
test('30 days before the mockup’s Friday, free day keeps it', () => {
  const s = streaks(plan, read('2027-02-04'), '2027-02-06');
  assert.deepEqual([s.now, s.freeUsed], [30, '2027-02-05']);
});
test('second miss in a month ends the streak', () => {
  const s = streaks(plan, read('2027-02-03'), '2027-02-06');
  assert.deepEqual([s.now, s.longest, s.freeUsed], [0, 29, '2027-02-04']);
});
test('marking yesterday restores the streak and free day', () => {
  const t = read('2027-02-04');
  assert.equal(yesterday(plan, t, '2027-02-06')!.date, '2027-02-05');
  for (const i of [0, 1]) t[key('2027-02-05', i)] = '2027-02-05';
  const s = streaks(plan, t, '2027-02-06');
  assert.deepEqual([s.now, s.freeUsed], [31, undefined]);
});
test('late catch-up does not restore a streak', () => {
  const t = read('2027-02-03');
  for (const d of ['2027-02-04', '2027-02-05']) for (const i of [0, 1]) t[key(d, i)] = '2027-02-07';
  assert.equal(streaks(plan, t, '2027-02-07').now, 0);
  assert.equal(dayState('2027-02-05', plan.find((d) => d.date === '2027-02-05'), t, '2027-02-07', {}), 'late');
});
test('each month has its own free day and Sundays never count', () => {
  const s = streaks(plan, read('2027-02-15', ['2027-01-30', '2027-02-01']), '2027-02-15');
  assert.deepEqual(s.free, { '2027-01': '2027-01-30', '2027-02': '2027-02-01' });
  assert.equal(s.now, 37);
});
test('a free day is not spent when there is no streak', () => assert.equal(streaks(plan, {}, '2027-01-20').freeUsed, undefined));
test('today does not count against you until it is over; partly read is not done', () => {
  const t = read('2027-01-05'); t[key('2027-01-06', 0)] = '2027-01-06';
  assert.equal(streaks(plan, t, '2027-01-06').now, 4);
  assert.equal(streaks(plan, t, '2027-01-07').freeUsed, '2027-01-06');
});
test('catch-up modes', () => {
  const t = read('2027-02-03');
  assert.equal(behind(plan, t, '2027-02-06').length, 4);
  assert.equal(catchUpItems(plan, t, '2027-02-06', 'sunday').length, 0);
  assert.equal(catchUpItems(plan, t, '2027-02-07', 'sunday').length, 6);
  assert.equal(catchUpItems(plan, t, '2027-02-06', 'now').length, 4);
  assert.equal(catchUpItems(plan, t, '2027-02-06', 'daily').length, 1);
  t[key('2027-02-04', 0)] = '2027-02-06';
  const daily = catchUpItems(plan, t, '2027-02-06', 'daily');
  assert.deepEqual(daily.map((x) => x.done), [true]);
});
