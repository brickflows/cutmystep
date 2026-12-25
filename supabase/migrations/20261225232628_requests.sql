-- Each row is one file a customer has sent us, with what the scanner found.
create table public.requests (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('fix', 'make', 'talk')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_path text not null unique,
  quantity integer not null default 1 check (quantity between 1 and 100000),
  note text not null default '' check (char_length(note) <= 2000),
  report jsonb not null default '{}' check (pg_column_size(report) < 200000),
  -- The team sets these two from the dashboard.
  status text not null default 'new'
    check (status in ('new', 'priced', 'paid', 'making', 'done', 'cancelled')),
  amount_ngn integer check (amount_ngn > 0),
  created_at timestamptz not null default now()
);
create index requests_user on public.requests (user_id, created_at desc);

alter table public.requests enable row level security;

-- Customers can read their own requests and add new ones. They can't set the
-- status or amount, or change a request once it is sent.
revoke all on public.requests from anon, authenticated;
grant select on public.requests to authenticated;
grant insert (id, kind, file_name, file_path, quantity, note, report) on public.requests to authenticated;

create policy "read own requests" on public.requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own requests" on public.requests
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and starts_with(file_path, (select auth.uid())::text || '/' || id::text || '/')
  );

-- Files are private, in a folder named after the customer's user id.
insert into storage.buckets (id, name, public, file_size_limit)
values ('parts', 'parts', false, 52428800);

create policy "read own files" on storage.objects
  for select to authenticated using (
    bucket_id = 'parts' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "add own files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'parts' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
