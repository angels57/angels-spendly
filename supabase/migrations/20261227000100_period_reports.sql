-- Mantener los importes vigentes al cierre, sin congelar movimientos corregidos.
create table public.plan_history (
  list_id uuid references public.lists(id) on delete cascade,
  currency text,
  effective_on date,
  snapshot jsonb not null,
  primary key (list_id,currency,effective_on)
);
alter table public.plan_history enable row level security;
revoke all on public.plan_history from public,anon,authenticated;
grant select on public.plan_history to authenticated;
create policy read_plan_history on public.plan_history for select to authenticated
  using (public.is_list_member(list_id));

insert into public.plan_history
select p.list_id,p.currency,public.local_today(u.time_zone),to_jsonb(p)
from public.pay_plans p join public.lists l on l.id=p.list_id
join public.profiles u on u.id=l.owner_id;

create function private.record_plan_version() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.plan_history(list_id,currency,effective_on,snapshot)
  select new.list_id,new.currency,public.local_today(u.time_zone),to_jsonb(new)
  from public.lists l join public.profiles u on u.id=l.owner_id where l.id=new.list_id
  on conflict(list_id,currency,effective_on) do update set snapshot=excluded.snapshot;
  return new;
end $$;
revoke execute on function private.record_plan_version() from public,anon,authenticated;
create trigger save_plan_version after insert or update on public.pay_plans
for each row execute function private.record_plan_version();

alter table public.categories add column report_group text
  check (report_group in ('needs','obligations','extra'));

-- Una fila por categoría y tipo de pago. Nunca se suman monedas distintas.
create function public.period_activity(p_list uuid,p_currency text,p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $$
  with movements as (
    select t.id,t.kind,t.category_id,t.amount,t.currency,c.name,
      case when a.automatic then 'obligations' when a.automatic=false then 'extra'
        else c.report_group end as bucket
    from public.transactions t
    left join public.categories c on c.id=t.category_id and c.list_id=t.list_id
    left join public.credit_allocations a on a.transaction_id=t.id and a.list_id=t.list_id and a.currency=t.currency
    where t.list_id=p_list and t.occurred_on>=p_from and t.occurred_on<p_to
  ), grouped as (
    select kind,category_id,name,bucket,(sum(amount)*100)::bigint as cents,count(*) as entries
    from movements where currency=p_currency group by kind,category_id,name,bucket
  ), transfers as (
    select p.for_debt,e.amount from public.pockets p join public.pocket_entries e on e.pocket_id=p.id
    where p.list_id=p_list and p.currency=p_currency and e.occurred_on>=p_from and e.occurred_on<p_to
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(g order by g.cents desc) from grouped g),'[]'::jsonb),
    'foreignCount',(select count(*) from movements where currency<>p_currency),
    'savings',coalesce((select sum(amount) from transfers where not for_debt),0),
    'reserve',coalesce((select sum(amount) from transfers where for_debt),0),
    'earliest',(select min(first_date) from (
      select min(occurred_on) as first_date from public.transactions where list_id=p_list and currency=p_currency
      union all select min(e.occurred_on) from public.pockets p join public.pocket_entries e on e.pocket_id=p.id
        where p.list_id=p_list and p.currency=p_currency
    ) dates)
  );
$$;
revoke execute on function public.period_activity(uuid,text,date,date) from public,anon;
grant execute on function public.period_activity(uuid,text,date,date) to authenticated;
notify pgrst,'reload schema';
