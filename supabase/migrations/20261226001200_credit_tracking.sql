alter table public.credit_plans
  add column tracking_from date not null default current_date,
  add column rule_id uuid unique;

-- Conservamos la asignación al deshacer un borrado. Solo se computan movimientos
-- existentes de la misma lista, moneda y tipo. Si cambia el importe, se revisa.
create table public.credit_allocations (
  transaction_id uuid primary key,
  list_id uuid not null,
  currency text not null,
  credit text not null,
  paid numeric(12,2) not null check (paid > 0),
  capital numeric(12,2) check (capital between 0 and paid),
  automatic boolean not null,
  foreign key(list_id,currency,credit) references public.credit_plans(list_id,currency,name) on delete cascade
);
create index credit_allocations_list on public.credit_allocations(list_id,currency,credit);
alter table public.credit_allocations enable row level security;
revoke all on public.credit_allocations from public,anon,authenticated;
grant select on public.credit_allocations to authenticated;
create policy read_allocations on public.credit_allocations for select to authenticated
  using (public.is_list_member(list_id));

create function public.link_credit_installment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.credit_allocations(transaction_id,list_id,currency,credit,paid,automatic)
  select new.id,c.list_id,c.currency,c.name,new.amount,true
  from public.credit_plans c join public.recurring_transactions r on r.id=c.rule_id and r.list_id=c.list_id
  where c.rule_id=new.recurring_id and c.list_id=new.list_id and c.currency=new.currency
    and new.occurred_on>=c.tracking_from and new.kind='expense'
  on conflict(transaction_id) do nothing;
  return new;
end $$;
revoke execute on function public.link_credit_installment() from public,anon,authenticated;
create trigger link_credit_installment after insert or update of recurring_id on public.transactions
for each row when (new.recurring_id is not null) execute function public.link_credit_installment();

create function public.credit_activity(p_list uuid,p_currency text,p_today date)
returns table(tx uuid,day date,paid numeric,note text,credit text,capital numeric,automatic boolean)
language sql stable security invoker set search_path='' as $$
  select t.id,t.occurred_on,t.amount,t.note,a.credit,
    case when a.paid=t.amount then a.capital end,coalesce(a.automatic,false)
  from public.transactions t
  left join public.credit_allocations a on a.transaction_id=t.id and a.list_id=t.list_id and a.currency=t.currency
  where t.list_id=p_list and t.currency=p_currency and t.kind='expense' and t.occurred_on<=p_today
    and (a.credit is not null or t.recurring_id is null)
    and exists(select from public.credit_plans c where c.list_id=p_list and c.currency=p_currency
      and (a.credit is null or c.name=a.credit) and c.tracking_from<=t.occurred_on)
  order by t.occurred_on,t.id;
$$;

create function public.assign_credit(p_list uuid,p_currency text,p_credit text,p_tx uuid,p_paid numeric,p_capital numeric,p_remove boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.credit_plans; t public.transactions; a public.credit_allocations; used numeric;
begin
  if public.is_list_owner(p_list) is not true then return false; end if;
  select * into c from public.credit_plans where list_id=p_list and currency=p_currency and name=p_credit for update;
  if not found then return false; end if;
  select * into t from public.transactions where id=p_tx and list_id=p_list and currency=p_currency
    and kind='expense' and occurred_on>=c.tracking_from and amount=p_paid for update;
  if not found then return false; end if;
  select * into a from public.credit_allocations where transaction_id=p_tx;
  if found and (a.list_id<>p_list or a.currency<>p_currency or a.credit<>p_credit) then return false; end if;
  if p_remove then
    if a.automatic then
      update public.credit_allocations set capital=null where transaction_id=p_tx;
    else
      delete from public.credit_allocations where transaction_id=p_tx;
    end if;
    return found;
  end if;
  if (t.recurring_id is not null and a.transaction_id is null) or p_capital is null
     or p_capital<0 or p_capital>t.amount or p_capital<>round(p_capital,2) then return false; end if;
  select coalesce(sum(x.capital),0) into used from public.credit_activity(p_list,p_currency,'infinity') x
    where x.credit=p_credit and x.tx<>p_tx;
  if used+p_capital>c.principal then return false; end if;
  insert into public.credit_allocations(transaction_id,list_id,currency,credit,paid,capital,automatic)
    values(p_tx,p_list,p_currency,p_credit,t.amount,p_capital,false)
    on conflict(transaction_id) do update set paid=excluded.paid,capital=excluded.capital;
  return true;
end $$;
revoke execute on function public.credit_activity(uuid,text,date),public.assign_credit(uuid,text,text,uuid,numeric,numeric,boolean) from public,anon;
grant execute on function public.credit_activity(uuid,text,date),public.assign_credit(uuid,text,text,uuid,numeric,numeric,boolean) to authenticated;
notify pgrst,'reload schema';
