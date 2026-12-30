-- The original reader checks membership and currency before returning any data.
-- STABLE shares its statement snapshot with the month and pay period totals.
alter function public.offline_home(uuid,text,date,uuid[]) set schema private;
revoke all on function private.offline_home(uuid,text,date,uuid[]) from authenticated,anon,public;

create function public.offline_home(p_list uuid,p_currency text,p_today date,p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  base jsonb := private.offline_home(p_list,p_currency,p_today,p_ids);
  month_start date := date_trunc('month',p_today)::date;
  pay_start date := (base#>>'{period,from}')::date;
begin
  return base || (
    with amounts as (
      select kind,category_id,
        coalesce(sum(amount*100) filter(where occurred_on>=month_start),0)::bigint m,
        coalesce(sum(amount*100) filter(where occurred_on>=pay_start),0)::bigint p
      from public.transactions
      where list_id=p_list and currency=p_currency
        and occurred_on between least(month_start,pay_start) and p_today
      group by kind,category_id
    )
    select jsonb_build_object(
      'month',jsonb_build_object('from',month_start,
        'income',coalesce(sum(m) filter(where kind='income'),0),
        'expenses',coalesce(sum(m) filter(where kind='expense'),0)),
      'pay',case when pay_start is not null then jsonb_build_object('from',pay_start,
        'income',coalesce(sum(p) filter(where kind='income'),0),
        'expenses',coalesce(sum(p) filter(where kind='expense'),0)) end,
      'spentThisMonth',coalesce(jsonb_object_agg(category_id,m)
        filter(where kind='expense' and category_id is not null),'{}'::jsonb)
    ) from amounts
  );
end $$;
revoke all on function public.offline_home(uuid,text,date,uuid[]) from public,anon;
grant execute on function public.offline_home(uuid,text,date,uuid[]) to authenticated;
notify pgrst,'reload schema';
