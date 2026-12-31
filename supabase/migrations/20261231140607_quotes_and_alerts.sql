-- Prices from makers, and emails to the team. Needs the makers migration first.
--
-- - quotes: which makers we asked for a price on a request, and what each one said
-- - jobs.maker_days: how many days the chosen maker needs, once we send them the job
-- - alerts: emails waiting to go to the team (new request, payment, message from a customer). The "alerts" Edge
--   Function sends them.

-- Quotes -----------------------------------------------------------------------------------------------

create table public.quotes (
  request_id uuid not null references public.requests (id) on delete cascade,
  maker_id uuid not null references public.makers (id) on delete cascade,
  -- Empty when they gave a price without being asked on WhatsApp.
  asked_at timestamptz,
  price_ngn integer check (price_ngn > 0),
  days integer check (days between 1 and 365),
  updated_at timestamptz not null default now(),
  primary key (request_id, maker_id)
);
create index quotes_maker on public.quotes (maker_id);
alter table public.quotes enable row level security;
revoke all on public.quotes from anon, authenticated;
grant select, insert, update, delete on public.quotes to authenticated;
create policy "team manages quotes" on public.quotes
  for all to authenticated using ((select public.is_team())) with check ((select public.is_team()));

alter table public.jobs add column maker_days integer check (maker_days between 1 and 365);

-- Alerts -----------------------------------------------------------------------------------------------

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('request', 'paid', 'message')),
  request_id uuid not null references public.requests (id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);
create index alerts_request on public.alerts (request_id, created_at);
create index alerts_waiting on public.alerts (created_at) where sent_at is null;
-- Only the server function touches this table.
alter table public.alerts enable row level security;
revoke all on public.alerts from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end;
$$;

-- Queues an alert and wakes the function that sends it. The call carries nothing: the function reads the queue.
create function public.queue_alert() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  about text;
  request uuid;
begin
  if tg_table_name = 'messages' then
    -- One email for a run of messages: not again within an hour, unless we've replied since.
    if new.from_team or exists (
      select 1 from public.alerts a
      where a.request_id = new.request_id and a.kind = 'message' and a.created_at > now() - interval '1 hour'
        and not exists (
          select 1 from public.messages m
          where m.request_id = a.request_id and m.from_team and m.created_at >= a.created_at
        )
    ) then
      return null;
    end if;
    about := 'message';
    request := new.request_id;
  elsif tg_op = 'INSERT' then
    about := 'request';
    request := new.id;
  else
    -- The team doesn't need telling about what it did itself.
    if public.is_team() then
      return null;
    end if;
    about := 'paid';
    request := new.id;
  end if;

  insert into public.alerts (kind, request_id) values (about, request);
  begin
    perform net.http_post(url := 'https://gtwpifqneaullopgngkt.supabase.co/functions/v1/alerts', body := '{}'::jsonb);
  exception when others then
    -- An alert must never stop a customer's request. This one goes out with the next.
    raise warning 'alert not sent: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.queue_alert from public, anon, authenticated;

create trigger requests_alert after insert on public.requests
  for each row execute function public.queue_alert();
create trigger requests_paid_alert after update of status on public.requests
  for each row when (new.status = 'paid' and old.status is distinct from 'paid') execute function public.queue_alert();
create trigger messages_alert after insert on public.messages
  for each row execute function public.queue_alert();

-- Takes the alerts that are waiting, so no other call sends them too. One that wasn't sent is free again after 5
-- minutes; after 3 days it's old news.
create function public.claim_alerts()
returns table (
  id uuid, kind text, request_id uuid, request_kind text, file_name text, note text, quantity integer,
  amount_ngn integer, spec jsonb, state text, message text
)
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.alerts a set claimed_at = now()
    where a.id in (
      select w.id from public.alerts w
      where w.sent_at is null and w.created_at > now() - interval '3 days'
        and (w.claimed_at is null or w.claimed_at < now() - interval '5 minutes')
      order by w.created_at limit 10
      for update skip locked
    )
    returning a.id, a.kind, a.request_id
  )
  select c.id, c.kind, c.request_id, r.kind, r.file_name, r.note, r.quantity, r.amount_ngn,
    r.report -> 'spec', coalesce(r.brief ->> 'state', r.report ->> 'state'),
    case when c.kind = 'message' then (
      select m.body from public.messages m where m.request_id = c.request_id and not m.from_team order by m.id desc limit 1
    ) end
  from claimed c join public.requests r on r.id = c.request_id
$$;
revoke all on function public.claim_alerts from public, anon, authenticated;
grant execute on function public.claim_alerts to service_role;

create function public.alert_sent(p_id uuid) returns void
language sql security definer set search_path = ''
as $$ update public.alerts set sent_at = now() where id = p_id $$;
revoke all on function public.alert_sent from public, anon, authenticated;
grant execute on function public.alert_sent to service_role;
