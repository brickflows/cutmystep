-- Makers, jobs, deadlines and progress updates. Needs the customer-area migration first (is_team, messages).
--
-- - makers: the fabricators who make our customers' parts: where they are, what they can do, how to reach them
-- - jobs: which maker is making each request, what we pay them, delivery, and their deadline
-- - a "ready by" date on each request, which the customer sees
-- - a photo or video on a message, for progress updates
--
-- Only the team sees makers and jobs. Customers never see who makes their part, or what we pay.

-- Makers -----------------------------------------------------------------------------------------------

create table public.makers (
  id uuid primary key default gen_random_uuid(),
  -- A short reference, like LAG-01, so a maker can be named in notes without their full details.
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,15}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  contact text not null default '' check (char_length(contact) <= 120),
  phone text not null default '' check (char_length(phone) <= 40),
  whatsapp boolean not null default true,
  email text not null default '' check (char_length(email) <= 200),
  state text not null default '' check (char_length(state) <= 60),
  city text not null default '' check (char_length(city) <= 80),
  address text not null default '' check (char_length(address) <= 500),
  -- What they can do and stock, in the words customers pick from (src/lib/catalogue.ts).
  processes text[] not null default '{}' check (cardinality(processes) <= 20),
  materials text[] not null default '{}' check (cardinality(materials) <= 40),
  -- Their limits: the thickest sheet they cut, and the biggest flat part their machines take, in mm.
  max_thickness numeric(5, 1) check (max_thickness > 0 and max_thickness <= 200),
  bed_length integer check (bed_length between 1 and 20000),
  bed_width integer check (bed_width between 1 and 20000),
  machines text not null default '' check (char_length(machines) <= 2000),
  -- How good their work has been, 1 to 5. Empty until we've used them.
  rating smallint check (rating between 1 and 5),
  notes text not null default '' check (char_length(notes) <= 2000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.makers enable row level security;
revoke all on public.makers from anon, authenticated;
grant select, insert, update, delete on public.makers to authenticated;
create policy "team manages makers" on public.makers
  for all to authenticated using ((select public.is_team())) with check ((select public.is_team()));

-- Jobs: the team's side of a request ---------------------------------------------------------------------

create table public.jobs (
  request_id uuid primary key references public.requests (id) on delete cascade,
  maker_id uuid references public.makers (id) on delete set null,
  maker_cost_ngn integer check (maker_cost_ngn >= 0),
  delivery_ngn integer check (delivery_ngn >= 0),
  maker_due date,
  -- When the job was sent to the maker.
  sent_at timestamptz,
  notes text not null default '' check (char_length(notes) <= 2000),
  updated_at timestamptz not null default now()
);
create index jobs_maker on public.jobs (maker_id);
alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;
grant select, insert, update, delete on public.jobs to authenticated;
create policy "team manages jobs" on public.jobs
  for all to authenticated using ((select public.is_team())) with check ((select public.is_team()));

-- The date we tell the customer it will be ready ---------------------------------------------------------

alter table public.requests add column due_date date;

create function public.team_schedule(p_request uuid, p_due date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_team() then
    raise exception 'only the team can set a date' using errcode = '42501';
  end if;
  update public.requests set due_date = p_due where id = p_request;
  if not found then
    raise exception 'no such request' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.team_schedule from public, anon;
grant execute on function public.team_schedule to authenticated;

-- A photo or video with a message ----------------------------------------------------------------------
-- The file sits in the customer's folder (<customer>/<request>/updates/...), so the customer can open it.

alter table public.messages
  add column file_path text check (char_length(file_path) <= 500),
  add column file_name text check (char_length(file_name) <= 200);
grant insert (file_path, file_name) on public.messages to authenticated;

-- As before, who wrote it is decided here. Now also: only the team attaches a file, and only one from this
-- request's updates folder, so a message can't point at anyone else's files.
create or replace function public.mark_message() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid;
begin
  new.author := auth.uid();
  select r.user_id into owner from public.requests r where r.id = new.request_id;
  new.from_team := public.is_team() and owner is distinct from new.author;
  if new.file_path is not null and (
    not new.from_team or not starts_with(new.file_path, owner::text || '/' || new.request_id::text || '/updates/')
  ) then
    raise exception 'only the team can attach a file, from this request''s folder' using errcode = '42501';
  end if;
  return new;
end;
$$;
