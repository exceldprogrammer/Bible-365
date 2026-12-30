import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Item } from './lib/progress.ts';
import { label, minutes } from './lib/plan.ts';

/** An open Bible whose pages move from the right side to the left as the year goes on. */
export function OpenBible({ part, title }: { part: number; title: string }) {
  const L = 5 + 66 * part, R = 5 + 66 * (1 - part);
  const edge = (s: number, t: number) => [[180 + s * 160, 130 - t], [180 + s * 115, 117 - t], [180 + s * 36, 115 - t], [180, 134 - t * 0.18]];
  const over = (c: number[][]) => `M${c[0]} C${c[1]} ${c[2]} ${c[3]}`;
  const block = (s: number, t: number) => { const b = edge(s, 0); return `${over(edge(s, t))}L${b[3]} C${b[2]} ${b[1]} ${b[0]}Z`; };
  let lines = '';
  for (const [s, t] of [[-1, L], [1, R]]) for (let i = 5; i < t - 2; i += 5) lines += over(edge(s, i));
  const top = 133 - Math.max(L, R) * 0.18;
  return (
    <svg class="open-bible" viewBox="0 48 360 100" role="img" aria-label={title}>
      <ellipse cx="180" cy="139" rx="164" ry="7" fill="#7d0c1f" />
      <path d="M12 130 C60 120 140 122 180 136 C220 122 300 120 348 130 L348 136 C300 127 222 129 180 143 C138 129 60 127 12 136Z" fill="#4d0613" />
      <path d={block(-1, L)} fill="#fff" /><path d={block(1, R)} fill="#fbe9eb" />
      <path d={lines} fill="none" stroke="#dba9b1" />
      <path d={`M175 ${top} L185 ${top} L187 146 L181 141 L174 147Z`} fill="#ffcb3d" />
    </svg>
  );
}
export const Ribbon = () => <svg width="20" height="26" viewBox="0 0 20 26" aria-hidden="true"><path d="M2 1 H18 V25 L10 18.5 L2 25Z" fill="#ffcb3d" stroke="#231216" stroke-width="1.5" stroke-linejoin="round" /></svg>;
export const Back = () => <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M13.5 4 L6.5 11 L13.5 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>;

export function Rows({ items, open, tick, current }: { items: Item[]; open: (x: Item) => void; tick: (x: Item) => void; current?: Item }) {
  return (
    <ul class="rows">
      {items.map((x) => {
        const name = label(x.r), on = current?.date === x.date && current.i === x.i;
        return (
          <li key={x.date + x.i}>
            <button class={x.done ? 'tick done' : 'tick'} role="checkbox" aria-checked={x.done} aria-label={`${name}, read`} onClick={() => tick(x)}>
              <span>{x.done && <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9.5 L7.5 13.5 L14.5 5" fill="none" stroke="#231216" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>}</span>
            </button>
            <button class="open" onClick={() => open(x)} aria-current={on ? 'true' : undefined}><b>{name}</b><small>{minutes([x.r])} min</small></button>
          </li>
        );
      })}
    </ul>
  );
}

export function Segments<T extends string>({ value, options, pick, name }: { value: T; options: [T, string][]; pick: (v: T) => void; name: string }) {
  return <div class="segments" role="group" aria-label={name}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => pick(v)}>{l}</button>)}</div>;
}

/** Runs an action, blocks double taps and shows a plain message if it fails. */
export function useAction(first = '') {
  const [busy, setBusy] = useState(false), [error, setError] = useState(first);
  const run = async (f: () => Promise<unknown>, message = 'That didn’t work. Check your connection and try again.') => {
    if (busy) return;
    setBusy(true); setError('');
    try { await f(); } catch (e) { console.error(e); setError(message); } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}
export const Problem = ({ children }: { children: ComponentChildren }) => (children ? <p class="problem" role="alert">{children}</p> : null);

/** A time field that saves when the person leaves it, not on every keystroke. */
export function TimeField({ value, save, name }: { value: string; save: (v: string) => void; name: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input type="time" aria-label={name} value={v} onInput={(e) => setV(e.currentTarget.value)} onBlur={() => (v && v !== value ? save(v) : setV(value))} />;
}

/** A password box that can show what was typed, so a slip doesn't lock someone out. */
export function PasswordField({ label, value, set, fresh }: { label: string; value: string; set: (v: string) => void; fresh: boolean }) {
  const [seen, setSeen] = useState(false);
  return (
    <div class="password">
      <label>{label}<input type={(seen ? 'text' : 'password') as 'password'} name="password" autocomplete={fresh ? 'new-password' : 'current-password'} autocapitalize="off" spellcheck={false} required value={value} onInput={(e) => set(e.currentTarget.value)} /></label>
      <button type="button" class="link" aria-pressed={seen} aria-label="Show password" onClick={() => setSeen(!seen)}>{seen ? 'Hide' : 'Show'}</button>
    </div>
  );
}
