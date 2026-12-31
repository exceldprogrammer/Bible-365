import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

const ua = navigator.userAgent;
export const isIos = () => /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** Pages opened inside apps such as Instagram can't be added to the Home Screen, and Google often refuses to sign people in there. */
const insideApp = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Snapchat|LinkedInApp|Pinterest|\bLine\/|; wv\)/i.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua));

type Kind = 'inside' | 'iphone' | 'android' | null;
const kind = (): Kind => (installed() ? null : !isIos() && !/Android/.test(ua) ? null : insideApp() ? 'inside' : isIos() ? 'iphone' : 'android');

// Android browsers offer their own prompt. It can arrive before anything is on screen, so it is kept here.
type Ask = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let ask: Ask | null = null, added = false;
const watchers = new Set<() => void>(), tell = () => watchers.forEach((f) => f());
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Ask; tell(); });
addEventListener('appinstalled', () => { ask = null; added = true; tell(); });

const LATER = 'b365:home-later';
const later = () => { try { return localStorage.getItem(LATER) === '1'; } catch { return false; } };

const Share = () => <svg class="inline" width="18" height="20" viewBox="0 0 18 20" role="img" aria-label="Share" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12.5V1.5M5.5 4.8L9 1.5l3.5 3.3M5 8H2.5v10.5h13V8H13" /></svg>;
const Dots = ({ up }: { up?: boolean }) => <svg class="inline" width="18" height="18" viewBox="0 0 18 18" role="img" aria-label="three dots" fill="currentColor">{[3, 9, 15].map((n) => <circle key={n} cx={up ? 9 : n} cy={up ? n : 9} r="1.9" />)}</svg>;

function Steps({ of }: { of: Exclude<Kind, null> }) {
  const [copied, setCopied] = useState<'' | 'yes' | 'no'>('');
  if (of === 'inside') {
    const browser = isIos() ? 'Safari' : 'Chrome';
    return (
      <>
        <h2>Open Bible 365 in {browser}</h2>
        <p>You’re inside another app, where Google sign-in and reminders may not work.</p>
        <ol><li>Tap the menu in the corner of this screen.</li><li>Choose “Open in {browser}”, “Open in browser” or similar.</li></ol>
        <p>If you can’t find it, copy this link and paste it into {browser}: <b>{location.host}</b></p>
        <button class="btn red" onClick={() => { (navigator.clipboard?.writeText(location.origin) ?? Promise.reject()).then(() => setCopied('yes'), () => setCopied('no')); }}>Copy the link</button>
        <p role="status">{copied === 'yes' ? `Copied. Now paste it into ${browser}.` : copied === 'no' ? `That didn’t copy. Type the link into ${browser} instead.` : ''}</p>
      </>
    );
  }
  const safari = !/CriOS|FxiOS|EdgiOS/.test(ua);
  return (
    <>
      <h2>Add to your Home Screen</h2>
      {of === 'iphone' ? (
        <ol>
          {safari ? <li>Tap the menu button beside the web address, often <Dots />, then tap <b>Share</b>. If you see <Share /> instead, tap that.</li> : <li>Tap <Share /> beside the web address. If it isn’t there, open this page in Safari.</li>}
          <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
          <li>If you see <b>Open as Web App</b>, keep it on. Then tap <b>Add</b>.</li>
          <li>Open Bible 365 from your Home Screen, sign in there and turn on notifications.</li>
        </ol>
      ) : (
        <ol>
          <li>Tap <Dots up /> beside the web address.</li>
          <li>Tap <b>Install and create shortcut</b>, <b>Install app</b> or <b>Add to Home screen</b>. The words depend on your browser.</li>
          <li>Tap <b>Install</b> or <b>Add</b>.</li>
          <li>Open Bible 365 from your Home Screen.</li>
        </ol>
      )}
    </>
  );
}

const TEXT = {
  inside: ['Open this in your browser', 'You’re inside another app, where Google sign-in and reminders may not work.'],
  iphone: ['Add Bible 365 to your Home Screen', 'On iPhone and iPad, reminders only work from there. Do this first, then sign in from the new icon.'],
  android: ['Add Bible 365 to your Home Screen', 'It opens like any other app, and it’s easier to find each day.'],
} as const;

/** Offers to put the app on the Home Screen. Shows nothing on computers or once it is there. */
export function AddToHome({ dismiss, signedIn, heading }: { dismiss?: boolean; signedIn?: boolean; heading?: ComponentChildren }) {
  const [, redraw] = useState(0), [hidden, setHidden] = useState(() => !!dismiss && later()), sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => { const f = () => redraw((n) => n + 1); watchers.add(f); return () => { watchers.delete(f); }; }, []);
  const k = kind();
  if (!k || hidden) return null;
  if (added) return <>{heading}<section class="home" role="status"><h2>Bible 365 is on your Home Screen</h2><p>Open it from there from now on.</p></section></>;
  const go = async () => {
    if (k !== 'android' || !ask) return sheet.current?.showModal();
    const a = ask;
    ask = null; // a browser lets each offer be used once
    await a.prompt();
    if ((await a.userChoice).outcome === 'accepted') added = true;
    tell();
  };
  const chrome = k === 'inside' && !isIos();
  return (
    <>
      {heading}
      <section class="home">
        <h2>{TEXT[k][0]}</h2>
        <p>{k === 'iphone' && signedIn ? 'On iPhone and iPad, reminders only work from there. Sign in again when you open the new icon, and your plan will be there.' : TEXT[k][1]}</p>
        {chrome && <a class="btn yellow" href={`intent://${location.host}/#Intent;scheme=https;package=com.android.chrome;end`}>Open in Chrome</a>}
        <button class={chrome ? 'link' : 'btn yellow'} onClick={go}>{k === 'android' && ask ? 'Add to Home Screen' : 'Show me how'}</button>
        {dismiss && <button class="link" onClick={() => { try { localStorage.setItem(LATER, '1'); } catch { /* storage is blocked */ } setHidden(true); }}>Not now</button>}
      </section>
      <dialog ref={sheet} class="sheet" onClick={(e) => { if (e.target === sheet.current) sheet.current?.close(); }}><div><Steps of={k} /><button class="btn plain" onClick={() => sheet.current?.close()}>Close</button></div></dialog>
    </>
  );
}
