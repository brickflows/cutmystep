-- One row for each time a customer opens the Paystack checkout.
create table public.payments (
  reference text primary key,
  request_id uuid references public.requests (id) on delete set null,
  amount_ngn integer not null check (amount_ngn > 0),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_request on public.payments (request_id);

-- Only the server function touches this table. Customers have no access at all.
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select, insert on public.payments to service_role;

-- Marks a payment as received, once. Returns whether the payment is good.
-- The request only becomes "paid" if this payment covers the price it has now, so an old
-- payment that Paystack reports again can't settle a newer price.
create function public.record_payment(p_reference text, p_kobo bigint, p_currency text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  payment public.payments;
begin
  select * into payment from public.payments where reference = p_reference for update;
  if not found or p_currency <> 'NGN' or p_kobo < payment.amount_ngn::bigint * 100 then
    return false;
  end if;
  if payment.paid_at is null then
    update public.payments set paid_at = now() where reference = p_reference;
    update public.requests set status = 'paid'
      where id = payment.request_id and status = 'priced' and amount_ngn = payment.amount_ngn;
  end if;
  return true;
end;
$$;
revoke all on function public.record_payment from public, anon, authenticated;
grant execute on function public.record_payment to service_role;
