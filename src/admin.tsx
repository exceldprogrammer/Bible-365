import { useEffect, useState } from 'preact/hooks';
import { accounts, removeAccount, setAdmin, type Account } from './data.ts';
import { localToday, longDate } from './lib/dates.ts';
import { Problem, useAction } from './parts.tsx';

const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const progress = (a: Account) => {
  if (!a.starts) return 'Hasn’t set up a plan yet';
  if (a.total && a.done >= a.total) return 'Finished the Bible';
  const read = `${a.done ? Math.max(1, Math.floor((a.done / a.total) * 100)) : 0}% read`, late = a.due - a.done_due;
  if (a.starts > localToday()) return `${read}, starts ${longDate(a.starts)}`;
  return `${read}, ${late ? `${count(late, 'reading')} behind` : 'up to date'}`;
};

/** Everyone's accounts. The database refuses all of this for anyone who isn't an admin. */
export function Admin({ user }: { user: string }) {
  const [list, setList] = useState<Account[] | null>(null), [shown, setShown] = useState(''), [search, setSearch] = useState('');
  const { busy, error, run } = useAction();
  const refresh = async () => setList(await accounts());
  useEffect(() => { run(refresh); }, []);
  const role = (a: Account) => {
    if (!a.admin && !confirm(`Make ${a.email} an admin? They’ll be able to see everyone’s account, remove accounts and choose other admins.`)) return;
    run(async () => { await setAdmin(a.id, !a.admin); await refresh(); });
  };
  const remove = (a: Account) => {
    if (!confirm(`Delete ${a.email}’s account, their plan and everything they’ve ticked off? This can’t be undone.`)) return;
    run(async () => { await removeAccount(a.id); setShown(''); await refresh(); });
  };
  const q = search.trim().toLowerCase(), found = list?.filter((a) => `${a.name ?? ''} ${a.email}`.toLowerCase().includes(q));
  const week = localToday(new Date(Date.now() - 6 * 864e5));
  return (
    <main class="admin">
      <header class="hero"><h1>Accounts</h1><p>Only admins can see this page.</p></header>
      {list && <dl class="stats"><div><dt>Accounts</dt><dd>{list.length}</dd></div><div><dt>Read this week</dt><dd>{list.filter((a) => a.last_read && a.last_read >= week).length}</dd></div><div><dt>Notifications on</dt><dd>{list.filter((a) => a.notifications).length}</dd></div></dl>}
      <section class="pad">
        <Problem>{error}</Problem>
        {!list && (error ? <button class="btn plain" onClick={() => run(refresh)}>Try again</button> : <p class="soft">Loading accounts…</p>)}
        {list && list.length > 5 && <input type="search" aria-label="Search by name or email" placeholder="Search by name or email" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />}
        {found && !found.length && <p class="soft">No account matches that.</p>}
        <ul class="accounts">{found?.map((a) => (
          <li key={a.id}>
            <button aria-expanded={shown === a.id} onClick={() => setShown(shown === a.id ? '' : a.id)}>
              <b>{a.name || a.email}{(a.admin || a.id === user) && <em>{a.id === user ? (a.admin ? 'You, admin' : 'You') : 'Admin'}</em>}</b>
              {a.name && <span>{a.email}</span>}
              <span>{progress(a)}</span>
            </button>
            {shown === a.id && <div>
              <p>Joined {longDate(localToday(new Date(a.joined)))}. {a.last_read ? `Last read on ${longDate(a.last_read)}.` : 'Nothing ticked off yet.'}</p>
              <p>{count(a.reminders, 'reminder')} a day, notifications {a.notifications ? 'on' : 'off'}.</p>
              {a.id === user ? <p class="soft">To delete your own account, go to Settings.</p> : <div class="pair">
                <button class="btn plain" disabled={busy} onClick={() => role(a)}>{a.admin ? 'Remove as admin' : 'Make admin'}</button>
                {!a.admin && <button class="btn quiet" disabled={busy} onClick={() => remove(a)}>Delete account</button>}
              </div>}
            </div>}
          </li>
        ))}</ul>
      </section>
    </main>
  );
}
