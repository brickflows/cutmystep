-- The customer area and the team view. Adds:
-- - design briefs ('cad') and enquiries ('talk'), which can arrive without a file
-- - a fixed price for fixing a model, set once in `settings`
-- - a history of each request's status, for the timeline customers see
-- - messages between a customer and the team on each request
-- - customer profiles (name, phone, delivery address) and whether they've had the welcome tour
-- - the team: who can see every request, price it, move it along and send files back

-- Briefs and enquiries -----------------------------------------------------------------------------

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check check (kind in ('fix', 'make', 'talk', 'cad'));

-- A design brief or an enquiry can arrive without a file. A part or a fix still needs one.
alter table public.requests alter column file_name drop not null, alter column file_path drop not null;
alter table public.requests add constraint requests_file_check
  check (kind in ('cad', 'talk') or (file_name is not null and file_path is not null));

alter table public.requests
  -- What it's for, what they need back, and by when.
  add column brief jsonb not null default '{}' check (pg_column_size(brief) < 20000),
  -- A note from the team that the customer sees, such as what a price includes.
  add column team_note text not null default '' check (char_length(team_note) <= 2000);

grant insert (brief) on public.requests to authenticated;

drop policy "add own requests" on public.requests;
create policy "add own requests" on public.requests
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and (file_path is null or starts_with(file_path, (select auth.uid())::text || '/' || id::text || '/'))
  );

-- The team -----------------------------------------------------------------------------------------

-- Add someone with: insert into public.team (user_id) select id from auth.users where email = '...';
create table public.team (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.team enable row level security;
revoke all on public.team from anon, authenticated;

create function public.is_team() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.team where user_id = (select auth.uid())) $$;
revoke all on function public.is_team from public, anon;
grant execute on function public.is_team to authenticated;

create policy "team reads every request" on public.requests
  for select to authenticated using ((select public.is_team()));
create policy "team reads every file" on storage.objects
  for select to authenticated using (bucket_id = 'parts' and (select public.is_team()));
-- The files we send back go in the customer's folder, so the customer can read them too.
create policy "team adds files" on storage.objects
  for insert to authenticated with check (bucket_id = 'parts' and (select public.is_team()));

-- Prices a request and moves it along. Customers can't call it.
create function public.team_update(p_request uuid, p_status text, p_amount integer, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_team() then
    raise exception 'only the team can change a request' using errcode = '42501';
  end if;
  if p_status = 'priced' and coalesce(p_amount, 0) <= 0 then
    raise exception 'a price needs an amount' using errcode = '22023';
  end if;
  update public.requests
    set status = p_status, amount_ngn = coalesce(p_amount, amount_ngn), team_note = coalesce(p_note, team_note)
    where id = p_request;
  if not found then
    raise exception 'no such request' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.team_update from public, anon;
grant execute on function public.team_update to authenticated;

-- The customer's email and phone, for the team. Profiles hold the rest.
create function public.team_customer(p_request uuid)
returns table (email text, phone text)
language sql stable security definer set search_path = ''
as $$
  select u.email::text, u.phone::text
  from auth.users u join public.requests r on r.user_id = u.id
  where r.id = p_request and public.is_team()
$$;
revoke all on function public.team_customer from public, anon;
grant execute on function public.team_customer to authenticated;

-- Customers cancel their own request, but only before it is paid.
create function public.cancel_request(p_request uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.requests set status = 'cancelled'
    where id = p_request and user_id = (select auth.uid()) and status in ('new', 'priced');
  return found;
end;
$$;
revoke all on function public.cancel_request from public, anon;
grant execute on function public.cancel_request to authenticated;

-- The fixed price for fixing a model -----------------------------------------------------------------

create table public.settings (
  id boolean primary key default true check (id),
  -- What fixing a customer's model costs, in naira. Empty: fixes are priced by hand like everything else.
  fix_fee_ngn integer check (fix_fee_ngn > 0)
);
insert into public.settings default values;
alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant select on public.settings to anon, authenticated;
create policy "anyone reads the settings" on public.settings for select to anon, authenticated using (true);

create function public.team_set_fix_fee(p_fee integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_team() then
    raise exception 'only the team can change the fee' using errcode = '42501';
  end if;
  update public.settings set fix_fee_ngn = nullif(p_fee, 0) where id;
end;
$$;
revoke all on function public.team_set_fix_fee from public, anon;
grant execute on function public.team_set_fix_fee to authenticated;

-- A fix arrives already priced at the fee, so the customer can pay straight away.
create function public.price_fix() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  fee integer;
begin
  select fix_fee_ngn into fee from public.settings;
  if fee is not null then
    new.status := 'priced';
    new.amount_ngn := fee;
  end if;
  return new;
end;
$$;
create trigger requests_price_fix before insert on public.requests
  for each row when (new.kind = 'fix') execute function public.price_fix();

-- Status history ---------------------------------------------------------------------------------------

create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  status text not null,
  at timestamptz not null default now()
);
create index request_events_request on public.request_events (request_id, id);
alter table public.request_events enable row level security;
revoke all on public.request_events from anon, authenticated;
grant select on public.request_events to authenticated;
-- Whoever can see the request can see its history: its customer, and the team.
create policy "read history of visible requests" on public.request_events
  for select to authenticated using (exists (select 1 from public.requests r where r.id = request_id));

create function public.log_status() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.request_events (request_id, status, at) values (new.id, 'new', new.created_at);
    -- A fix can arrive already priced.
    if new.status <> 'new' then
      insert into public.request_events (request_id, status) values (new.id, new.status);
    end if;
  elsif new.status is distinct from old.status then
    insert into public.request_events (request_id, status) values (new.id, new.status);
  end if;
  return null;
end;
$$;
create trigger requests_log_status after insert or update of status on public.requests
  for each row execute function public.log_status();

insert into public.request_events (request_id, status, at) select id, 'new', created_at from public.requests;
insert into public.request_events (request_id, status) select id, status from public.requests where status <> 'new';

-- Messages ---------------------------------------------------------------------------------------------

create table public.messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_team boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_request on public.messages (request_id, id);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (request_id, body) on public.messages to authenticated;
create policy "read messages on visible requests" on public.messages
  for select to authenticated using (exists (select 1 from public.requests r where r.id = request_id));
create policy "write on visible requests" on public.messages
  for insert to authenticated with check (
    author = (select auth.uid()) and exists (select 1 from public.requests r where r.id = request_id)
  );

-- Who wrote it, and whether it's from the team, is decided here, never by the browser.
create function public.mark_message() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.author := auth.uid();
  new.from_team := public.is_team()
    and not exists (select 1 from public.requests r where r.id = new.request_id and r.user_id = new.author);
  return new;
end;
$$;
create trigger messages_mark before insert on public.messages
  for each row execute function public.mark_message();

-- Profiles ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  company text not null default '' check (char_length(company) <= 120),
  phone text not null default '' check (char_length(phone) <= 40),
  address text not null default '' check (char_length(address) <= 500),
  -- When they finished or skipped the welcome tour.
  toured_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (full_name, company, phone, address, toured_at) on public.profiles to authenticated;
grant update (full_name, company, phone, address, toured_at) on public.profiles to authenticated;
create policy "read own profile, team reads all" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_team()));
create policy "add own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "change own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
