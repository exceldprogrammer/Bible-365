import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePlan, minutes, label, summary, yearFrom, TOTAL_CHAPTERS, TOTAL_WORDS, type Structure } from '../src/lib/plan.ts';
const S: Structure = JSON.parse(readFileSync(new URL('../src/data/structure.json', import.meta.url), 'utf8'));

for (const [start, end] of [['2027-01-01', '2027-12-31'], ['2027-03-10', '2027-12-31'], ['2027-06-01', '2027-12-31'], ['2027-09-15', yearFrom('2027-09-15')], ['2026-12-31', '2027-12-31'], ['2027-02-28', '2027-12-31']]) {
  test(`covers the Bible once from ${start} to ${end}`, () => {
    const plan = makePlan(S, start, end);
    const got = new Map<string, number[]>();
    for (const d of plan) {
      assert.ok(d.readings.length >= 3);
      for (const r of d.readings) {
        const n = S.find((b) => b[0] === r.b)![2][r.c - 1][0].length, [a, z] = r.v ?? [1, n];
        const k = `${r.b} ${r.c}`, l = got.get(k) ?? [];
        for (let v = a; v <= z; v++) l.push(v);
        got.set(k, l);
        assert.equal(r.end, z === n);
      }
    }
    assert.equal(got.size, TOTAL_CHAPTERS);
    let verses = 0;
    for (const [b, , chs] of S) chs.forEach(([w], i) => { assert.deepEqual(got.get(`${b} ${i + 1}`), w.map((_, j) => j + 1)); verses += w.length; });
    assert.equal(verses, 31102);
    const m = plan.map((d) => minutes(d.readings)), avg = m.reduce((a, b) => a + b) / m.length;
    assert.ok(Math.min(...m) > avg * 0.6 && Math.max(...m) < avg * 1.6, `${Math.min(...m)} ${avg} ${Math.max(...m)}`);
  });
}
test('matches the approved 2027 schedule', { skip: !process.env.PLAN }, () => {
  const py = JSON.parse(readFileSync(process.env.PLAN!, 'utf8'));
  const js = makePlan(S, '2027-01-01', '2027-12-31');
  assert.deepEqual(js.map((d) => [d.date, d.readings.map(label)]), py.map((d: any) => [d.date, d.readings.map((r: any) => r.label)]));
});
test('words and summary', () => {
  const plan = makePlan(S, '2027-01-01', '2027-12-31');
  const w = plan.flatMap((d) => d.readings).reduce((a, r) => a + r.w, 0);
  assert.ok(Math.abs(w - TOTAL_WORDS) < 1000, String(w));
  assert.equal(summary(plan[0].readings), 'Genesis 1–3, Matthew 1 and Psalm 1');
});
