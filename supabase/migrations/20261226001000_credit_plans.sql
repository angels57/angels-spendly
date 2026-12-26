-- Saldos declarados. No son movimientos, ni programan pagos.
create table public.credit_plans (
  list_id uuid references public.lists(id) on delete cascade,
  currency text check (currency ~ '^[A-Z]{3}$'),
  name text check (length(trim(name)) between 1 and 60),
  principal numeric(12,2) not null check (principal >= 0),
  installment numeric(12,2) not null check (installment > 0),
  primary key (list_id,currency,name)
);
alter table public.credit_plans enable row level security;
revoke all on public.credit_plans from public,anon,authenticated;
grant select on public.credit_plans to authenticated;
create policy read_credit_plans on public.credit_plans for select to authenticated
using (public.is_list_member(list_id));
notify pgrst,'reload schema';
