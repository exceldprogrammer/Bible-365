import { useEffect, useState } from 'preact/hooks';
import { book } from './data.ts';
import { label, type Reading } from './lib/plan.ts';
import { Back, Problem, Shade } from './parts.tsx';

const SIZE = 'b365:size';
export function Reader({ r, position, version, swap, close, finish, finishLabel, previous }: { r: Reading; position: string; version: 'KJV' | 'WEB'; swap: () => void; close: () => void; finish: () => void; finishLabel: string; previous?: () => void }) {
  const [verses, setVerses] = useState<[number, string][] | null>(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  const [size, setSize] = useState(() => Number(localStorage.getItem(SIZE)) || 19);
  const [a, z] = r.v ?? [1, Infinity];
  useEffect(() => {
    let live = true;
    setVerses(null); setFailed(false);
    book(version, r.b).then((b) => live && setVerses(b[r.c - 1].filter(([n]) => n >= a && (n <= z || r.end))), () => live && setFailed(true));
    return () => { live = false; };
  }, [version, r.b, r.c, a, tries]);
  const bigger = () => { const s = size >= 27 ? 17 : size + 2; setSize(s); localStorage.setItem(SIZE, String(s)); };
  return (
    <article class="reader">
      <header>
        <button class="icon back" aria-label="Close this chapter" onClick={close}><Back /></button>
        <span>{position}</span>
        <Shade />
        <button class="icon size" aria-label="Change text size" onClick={bigger}>Aa</button>
        <button class="version" aria-label={`${version === 'KJV' ? 'King James' : 'World English Bible'}. Change version`} onClick={swap}>{version}</button>
      </header>
      <div class="text" key={label(r) + version} tabIndex={0} role="region" aria-label={label(r)} style={{ fontSize: `${size}px` }}>
        <h1>{label(r)}</h1>
        {verses?.map(([n, t]) => <p key={n}><sup>{n}</sup>{t}</p>)}
        {!verses && !failed && <p class="soft">Opening {label(r)}</p>}
        {failed && <><Problem>We couldn’t open this chapter. Check your connection.</Problem><button class="btn plain" onClick={() => setTries(tries + 1)}>Try again</button></>}
      </div>
      <footer>{previous && <button class="btn plain previous" aria-label="Previous chapter" onClick={previous}><Back /></button>}<button class="btn red" onClick={finish}>{finishLabel}</button></footer>
    </article>
  );
}
