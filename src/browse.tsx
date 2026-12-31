import { useState } from 'preact/hooks';
import { NEW, OLD, isPlace, type Place } from './lib/books.ts';
import { chapterName } from './lib/plan.ts';
import { Segments } from './parts.tsx';

const LAST = 'b365:last';
export const lastPlace = (): Place | null => { try { const p = JSON.parse(localStorage.getItem(LAST) ?? 'null'); return isPlace(p) ? p : null; } catch { return null; } };
export const rememberPlace = (p: Place) => { try { localStorage.setItem(LAST, JSON.stringify(p)); } catch { /* storage is blocked */ } };

/** Every book and chapter, to read outside the plan. */
export function Browse({ current, open }: { current: Place | null; open: (p: Place) => void }) {
  const last = current ?? lastPlace();
  const [part, setPart] = useState<'old' | 'new'>(last && NEW.some(([b]) => b === last.b) ? 'new' : 'old'), [shown, setShown] = useState(last?.b ?? '');
  return (
    <main class="browse">
      <header class="hero"><h1>Bible</h1><p>Read any chapter, any time. Tick off your plan on the Today page.</p></header>
      <section class="pad">
        {last && !current && <button class="btn red" onClick={() => open(last)}>Go back to {chapterName(last)}</button>}
        <Segments name="Testament" value={part} pick={setPart} options={[['old', 'Old Testament'], ['new', 'New Testament']]} />
        <ul class="books">{(part === 'old' ? OLD : NEW).map(([b, n]) => (
          <li key={b}>
            <button class="open" aria-expanded={shown === b} onClick={() => (n === 1 ? open({ b, c: 1 }) : setShown(shown === b ? '' : b))}><b>{b === 'Psalm' ? 'Psalms' : b}</b><small>{n === 1 ? '1 chapter' : `${n} chapters`}</small></button>
            {shown === b && n > 1 && <div class="chapters">{Array.from({ length: n }, (_, i) => <button key={i} aria-label={`${b} ${i + 1}`} aria-current={current?.b === b && current.c === i + 1 ? 'true' : undefined} onClick={() => open({ b, c: i + 1 })}>{i + 1}</button>)}</div>}
          </li>
        ))}</ul>
      </section>
    </main>
  );
}
