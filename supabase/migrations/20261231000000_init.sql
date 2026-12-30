create extension if not exists pg_cron;
create extension if not exists pg_net;

-- One row per reader. start_date is null until they finish setting up.
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  start_date date,
  end_date date,
  tz text not null default 'Africa/Lagos',
  reads_in text not null default 'app' check (reads_in in ('app', 'own')),
  version text not null default 'KJV' check (version in ('KJV', 'WEB')),
  catch_up text check (catch_up in ('sunday', 'now', 'daily')),
  catch_up_on date,
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
-- What the reminders say each day. The app works out the plan; the server only needs its summary.
create table public.plan_days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  summary text not null check (length(summary) < 600),
  readings smallint not null check (readings between 1 and 100),
  minutes smallint not null,
  primary key (user_id, date)
);
create table public.ticks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  i smallint not null,
  read_on date not null,
  primary key (user_id, date, i),
  foreign key (user_id, date) references public.plan_days on delete cascade
);
create table public.reminders (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  at time(0) not null,
  last_sent date,
  primary key (user_id, at)
);
-- Only real push services, so the sender cannot be pointed at other addresses.
create table public.push_subscriptions (
  endpoint text primary key check (length(endpoint) < 1000),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  created_at timestamptz not null default now(),
  constraint push_host check (endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/')
);
create index on public.push_subscriptions (user_id);

do $$ declare t text; begin
  foreach t in array array['profiles', 'plan_days', 'ticks', 'reminders', 'push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- An unknown time zone would break sending for everyone, so refuse it here.
create function public.check_tz() returns trigger language plpgsql set search_path = '' as $$
begin
  perform now() at time zone new.tz;
  return new;
end $$;
create trigger check_tz before insert or update of tz on public.profiles for each row execute function public.check_tz();

-- Start (or restart) a plan in one step.
create function public.start_plan(p_start date, p_end date, p_days jsonb) returns void language plpgsql set search_path = '' as $$
begin
  if jsonb_array_length(p_days) > 400 then raise exception 'plan too long'; end if;
  delete from public.plan_days where user_id = auth.uid();
  insert into public.profiles (user_id, start_date, end_date) values (auth.uid(), p_start, p_end)
    on conflict (user_id) do update set start_date = p_start, end_date = p_end, catch_up = null, catch_up_on = null;
  insert into public.plan_days (user_id, date, summary, readings, minutes)
    select auth.uid(), d.date, d.summary, d.readings, d.minutes
    from jsonb_to_recordset(p_days) as d(date date, summary text, readings smallint, minutes smallint);
end $$;

-- A browser belongs to whoever is signed in on it now.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create function public.delete_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

-- Reminder sending -----------------------------------------------------------
create schema private;
create table private.config (key text primary key, value text not null);
insert into private.config values ('cron_secret', encode(extensions.gen_random_bytes(32), 'hex'));

create view private.due as
  select r.user_id, r.at, (now() at time zone p.tz)::date as today
  from public.reminders r join public.profiles p using (user_id)
  where (now() at time zone p.tz)::time - r.at between interval '0' and interval '5 minutes'
    and r.last_sent is distinct from (now() at time zone p.tz)::date;

-- Marks reminders as sent and returns what to send. Nothing comes back for people who have finished today's reading.
create function public.take_due_reminders() returns table (endpoint text, p256dh text, auth text, title text, body text)
language sql security definer set search_path = '' as $$
  with due as (
    update public.reminders r set last_sent = d.today from private.due d
    where r.user_id = d.user_id and r.at = d.at returning r.user_id, d.today
  ), people as (select distinct user_id, today from due),
  state as (
    select p.user_id, p.today, pr.start_date, pd.summary, pd.minutes, pd.readings,
      (select count(*) from public.ticks t where t.user_id = p.user_id and t.date = p.today) as done,
      (select coalesce(sum(x.readings), 0) from public.plan_days x where x.user_id = p.user_id and x.date < p.today)
        - (select count(*) from public.ticks t where t.user_id = p.user_id and t.date < p.today) as behind
    from people p join public.profiles pr using (user_id)
    left join public.plan_days pd on pd.user_id = p.user_id and pd.date = p.today
  )
  select s.endpoint, s.p256dh, s.auth,
    case when st.readings is null then 'Sunday is free for catching up'
         when st.done = 0 then 'Day ' || (st.today - st.start_date + 1) || ' is ready'
         else 'Nearly done with day ' || (st.today - st.start_date + 1) end,
    case when st.readings is null then st.behind || case when st.behind = 1 then ' reading' else ' readings' end || ' to catch up on.'
         when st.done = 0 then st.summary || '. About ' || st.minutes || ' minutes.'
         else (st.readings - st.done) || ' of ' || st.readings || ' readings left today.' end
  from state st join public.push_subscriptions s using (user_id)
  where case when st.readings is null then st.behind > 0 else st.done < st.readings end;
$$;

create function public.push_config() returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_object_agg(key, value) from private.config;
$$;
create function public.save_vapid(p_public text, p_private text) returns void language sql security definer set search_path = '' as $$
  insert into private.config values ('vapid_public', p_public), ('vapid_private', p_private) on conflict do nothing;
$$;
create function public.push_public_key() returns text language sql stable security definer set search_path = '' as $$
  select value from private.config where key = 'vapid_public';
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.start_plan, public.save_push, public.delete_account, public.push_public_key to authenticated;
grant execute on function public.take_due_reminders, public.push_config, public.save_vapid to service_role;

-- Runs every minute, and calls the sender only when somebody is due. private.config needs 'function_url' (see README).
create function private.kick() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.due) then
    perform net.http_post(
      url := (select value from private.config where key = 'function_url'),
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select value from private.config where key = 'cron_secret')),
      body := '{}'::jsonb)
    where exists (select 1 from private.config where key = 'function_url');
  end if;
end $$;
select cron.schedule('send-reminders', '* * * * *', 'select private.kick()');
