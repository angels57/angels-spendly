-- Private balance confirmation. Amounts and ledger reference in minor units.
create table public.cash_checks (
 user_id uuid not null references auth.users(id) on delete cascade,
 list_id uuid not null references public.lists(id) on delete cascade,
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 confirmed_on date not null,
 daviplata bigint not null check(daviplata between 0 and 999999999999),
 nequi bigint not null check(nequi between 0 and 999999999999),
 cash bigint not null check(cash between 0 and 999999999999),
 baseline bigint not null,
 primary key(user_id,list_id,currency)
);
alter table public.cash_checks enable row level security;
revoke all on public.cash_checks from public,anon,authenticated;
grant select,insert,update on public.cash_checks to authenticated;
create policy own_cash on public.cash_checks for all to authenticated
 using (user_id=(select auth.uid()) and public.is_list_member(list_id))
 with check(user_id=(select auth.uid()) and public.is_list_member(list_id));

-- Net flow up to today, excluding money set aside in pockets.
create function public.home_flow(p_list uuid,p_currency text,p_from date,p_today date)
returns bigint language sql stable security invoker set search_path='' as $$
 select (select coalesce(sum(case when kind='income' then amount else -amount end)*100,0)
 from public.transactions where list_id=p_list and currency=p_currency and occurred_on between p_from and p_today)::bigint
 - (select coalesce(sum(e.amount),0) from public.pocket_entries e join public.pockets p on p.id=e.pocket_id
 where p.list_id=p_list and p.currency=p_currency and e.occurred_on between p_from and p_today)::bigint
$$;
-- Next run is the first unposted payment. Include payday itself for credit obligations.
create function public.home_dues(p_list uuid,p_currency text,p_payday date)
returns table(day date,label text,cents bigint) language sql stable security invoker set search_path='' as $$
 select d.due,coalesce(nullif(r.note,''),c.name,'—'),(r.amount*100)::bigint
 from public.recurring_transactions r
 left join public.categories c on c.id=r.category_id and c.list_id=r.list_id
 cross join generate_series(0,4) i
 cross join lateral (select case when i=0 then r.next_run else public.recurrence_date(r.start_date,r.frequency,r.generated_count+i,r.first_day,r.second_day) end as due) d
 where r.list_id=p_list and r.currency=p_currency and r.kind='expense'
 and r.next_run<=p_payday and (r.end_date is null or d.due<=r.end_date)
 and (d.due<p_payday or (d.due=p_payday and (r.credit_reminder or c.report_group='obligations' or exists(select from public.credit_plans cp where cp.rule_id=r.id))))
 order by d.due,r.id
$$;
revoke all on function public.home_flow(uuid,text,date,date), public.home_dues(uuid,text,date) from public,anon;
grant execute on function public.home_flow(uuid,text,date,date), public.home_dues(uuid,text,date) to authenticated;
notify pgrst,'reload schema';
