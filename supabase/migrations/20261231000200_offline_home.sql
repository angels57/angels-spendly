-- STABLE keeps every read (including receipts) on the calling statement's snapshot.
create function public.offline_home(p_list uuid,p_currency text,p_today date,p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 anchor public.cash_checks;
 plan public.pay_plans;
 start_day date;
 payday date;
begin
 if uid is null or not exists (
   select from (select l.id,l.currency from public.lists l join public.list_members m on l.id=m.list_id
    where m.user_id=uid order by l.created_at limit 1) active
   where active.id=p_list and active.currency=p_currency
 ) then raise insufficient_privilege; end if;

 select * into anchor from public.cash_checks
 where user_id=uid and list_id=p_list and currency=p_currency and confirmed_on<=p_today;
 select * into plan from public.pay_plans
 where list_id=p_list and currency=p_currency and cardinality(categories)=(select count(distinct id) from unnest(categories) id);
 if found then
   -- Clamp both pay dates to the last day of their month, like payPeriod.
   select max(d) filter(where d<=p_today),min(d) filter(where d>p_today) into start_day,payday
   from generate_series(-1,1) offset_month
   cross join lateral (select (date_trunc('month',p_today)+make_interval(months=>offset_month))::date as m) month_start
   cross join unnest(array[plan.first_day,plan.second_day]) n
   cross join lateral (select least(m+n-1,(m+interval '1 month')::date-1) d) dates;
 end if;
 return jsonb_build_object(
  'revision',(extract(epoch from statement_timestamp())*1000000)::bigint,
  'anchor',anchor.confirmed_on,'opening',coalesce(anchor.daviplata+anchor.nequi+anchor.cash-anchor.baseline,0),
  'period',case when payday is not null then jsonb_build_object('from',start_day,'to',payday,'end',payday-1) end,
  'history',array(select jsonb_build_object('amountCents',total_cents,'kind',kind,'categoryId',category_id,'currency',currency,'count',transaction_count)
    from public.transaction_summary(p_list,anchor.confirmed_on,p_today+1) order by currency,kind,category_id),
  'pockets',array(select jsonb_build_object('id',id,'name',name,'balanceCents',balance)
    from public.pocket_summary(p_list,p_currency,p_today,p_today+1)),
  'loans',public.personal_snapshot(p_list,p_currency),
  'dues',array(select to_jsonb(d) from public.home_dues(p_list,p_currency,coalesce(payday,p_today+8)) d),
  'categories',array(select jsonb_build_object('id',c.id,'kind',c.kind,'name',c.name,'emoji',c.emoji,'color',c.color,
    'keywords',c.keywords,'budgetCents',(b.amount*100)::bigint)
    from public.categories c left join public.budgets b on b.category_id=c.id and b.list_id=c.list_id and b.currency=p_currency
    where c.list_id=p_list order by c.sort_order),
  'recent',array(select jsonb_build_object('id',id,'date',occurred_on,'note',note,'categoryId',category_id,
     'kind',kind,'amountCents',(amount*100)::bigint,'currency',currency)
     from public.transactions where list_id=p_list order by occurred_on desc,created_at desc,id desc limit 30),
  'receipts',array(select operation from private.offline_receipts
     where user_id=uid and list_id=p_list and currency=p_currency and id=any(p_ids))
 );
end $$;
revoke all on function public.offline_home(uuid,text,date,uuid[]) from public,anon;
grant execute on function public.offline_home(uuid,text,date,uuid[]) to authenticated;
notify pgrst,'reload schema';
