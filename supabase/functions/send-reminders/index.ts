// Sends due reminders as web push messages. Called every minute by the database (private.kick) when somebody is due.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const must = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };

async function config() {
  let c = must(await db.rpc('push_config'));
  if (!c.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    must(await db.rpc('save_vapid', { p_public: k.publicKey, p_private: k.privateKey }));
    c = must(await db.rpc('push_config'));
  }
  return c;
}

Deno.serve(async (req) => {
  const c = await config();
  if (req.headers.get('x-cron-secret') !== c.cron_secret) return new Response('no', { status: 401 });
  const due = must(await db.rpc('take_due_reminders')) ?? [];
  let sent = 0;
  const gone: string[] = [];
  const send = async (r: { endpoint: string; p256dh: string; auth: string; title: string; body: string }) => {
    try {
      const q = webpush.generateRequestDetails({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        JSON.stringify({ title: r.title, body: r.body }),
        { TTL: 3 * 3600, urgency: 'high', vapidDetails: { subject: c.subject ?? 'https://bible-365.vercel.app', publicKey: c.vapid_public, privateKey: c.vapid_private } });
      const res = await fetch(q.endpoint, { method: 'POST', headers: q.headers as Record<string, string>, body: q.body, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
      await res.body?.cancel();
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) gone.push(r.endpoint);
      else console.error('push refused', res.status, new URL(r.endpoint).host);
    } catch (e) { console.error('push failed', String(e)); }
  };
  for (let i = 0; i < due.length; i += 50) await Promise.all(due.slice(i, i + 50).map(send));
  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone);
  return Response.json({ due: due.length, sent, gone: gone.length });
});
