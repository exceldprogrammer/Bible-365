-- Admins can see every account and its progress, remove accounts, and choose other admins.
-- The list sits outside the API's reach, and every function below checks it on each call.
create table private.admins (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.admins enable row level security;

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = auth.uid());
$$;

create function private.require_admin() returns void language plpgsql stable set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
end $$;

-- "due" counts readings up to yesterday, so nobody looks behind for a day that isn't over.
-- One JSON value, because the API cuts long lists of rows at 1,000.
create function public.admin_accounts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(a) order by a.joined desc), '[]') from (
      select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name') as name,
        u.created_at as joined, p.start_date as starts, m.user_id is not null as admin,
        coalesce(d.total, 0) as total, coalesce(d.due, 0) as due, coalesce(t.done, 0) as done, coalesce(t.done_due, 0) as done_due, t.last_read,
        (select count(*) from public.reminders r where r.user_id = u.id) as reminders,
        exists (select 1 from public.push_subscriptions s where s.user_id = u.id) as notifications
      from auth.users u
      left join public.profiles p on p.user_id = u.id
      left join private.admins m on m.user_id = u.id
      cross join lateral (select (now() at time zone coalesce(p.tz, 'UTC'))::date as today) n
      left join lateral (select sum(x.readings) as total, sum(x.readings) filter (where x.date < n.today) as due from public.plan_days x where x.user_id = u.id) d on true
      left join lateral (select count(*) as done, count(*) filter (where x.date < n.today) as done_due, max(x.read_on) as last_read from public.ticks x where x.user_id = u.id) t on true
    ) a
  );
end $$;

-- Nobody can drop their own role here, so an admin can't lock themselves out by mistake.
create function public.admin_set(p_user uuid, p_admin boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_user = auth.uid() then raise exception 'you cannot change your own role'; end if;
  if p_admin then insert into private.admins (user_id) values (p_user) on conflict do nothing;
  else delete from private.admins where user_id = p_user; end if;
end $$;

create function public.admin_remove(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from private.admins where user_id = p_user) then raise exception 'take the admin role away first'; end if;
  delete from auth.users where id = p_user;
end $$;

revoke execute on function public.is_admin, public.admin_accounts, public.admin_set, public.admin_remove, private.require_admin from public, anon, authenticated;
grant execute on function public.is_admin, public.admin_accounts, public.admin_set, public.admin_remove to authenticated;
