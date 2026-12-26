alter table public.recurring_transactions add column credit_reminder boolean not null default false;

alter table public.profiles
  add column notify_pay_period boolean not null default false,
  add column notify_savings boolean not null default false,
  add column notify_credit boolean not null default false;

-- Los límites son locales y el día 31 se ajusta al último día de cada mes.
create function private.plan_alerts(p_list uuid,p_now timestamp,p_since timestamptz,
  p_budget boolean,p_savings boolean,p_credit boolean)
returns table(key text,kind text,data jsonb)
language plpgsql stable security invoker set search_path='' as $$
declare
  d date:=p_now::date;
  m date:=date_trunc('month',p_now)::date;
  cur text;
  plan public.pay_plans;
  first_date date;
  next_date date;
  prefix text;
  spent bigint;
  monthly bigint;
  capacity bigint;
  remaining bigint;
  saved bigint;
begin
  if not (p_budget or p_savings or p_credit) or extract(hour from p_now) not between 9 and 19 then return; end if;
  select currency into cur from public.lists where id=p_list;
  prefix:=p_list::text||':'||cur||':';
  select * into plan from public.pay_plans where list_id=p_list and currency=cur;
  if found and (p_budget or p_savings) then
    select max(payday) filter(where payday<=d), min(payday) filter(where payday>d)
    into first_date,next_date
    from (
      select least(month_start::date+(payday_no-1), (month_start+interval '1 month')::date-1) payday
      from generate_series(m-interval '1 month',m+interval '1 month',interval '1 month') month_start
      cross join unnest(array[plan.first_day,plan.second_day]) payday_no
    ) days;
    if p_budget and plan.wants>0 then
      -- Misma regla que available(): quincena, mes y topes individuales.
      with usage as (
        select c.id,b.amount,
          coalesce(sum(t.amount) filter(where t.occurred_on>=first_date and t.occurred_on<next_date),0)*100 period_total,
          coalesce(sum(t.amount) filter(where t.occurred_on>=m and t.occurred_on<m+interval '1 month'),0)*100 month_total
        from public.categories c
        left join public.budgets b on b.list_id=p_list and b.category_id=c.id and b.currency=cur
        left join public.transactions t on t.list_id=p_list and t.category_id=c.id and t.currency=cur
          and t.kind='expense' and t.occurred_on>=least(m,first_date)
          and t.occurred_on<greatest(next_date,(m+interval '1 month')::date)
        where c.list_id=p_list and c.id=any(plan.categories) and c.kind='expense'
        group by c.id,b.amount
      )
      select sum(period_total),sum(month_total),
        case when bool_and(amount is not null) then sum(greatest(0,amount*100-month_total)) end
      into spent,monthly,capacity from usage having count(*)=cardinality(plan.categories);
      if spent is not null then
        remaining:=least(plan.wants-spent,2*plan.wants-monthly,capacity);
        if remaining*5<=plan.wants then
          kind:=case when remaining<=0 then 'period_limit' else 'period_low' end;
          key:=kind||':'||prefix||first_date;
          data:=jsonb_build_object('currency',cur,'amountCents',abs(remaining));
          return next;
        end if;
      end if;
    end if;
    if p_savings and d=next_date-1 and plan.savings>0 then
      select coalesce(sum(e.amount),0) into saved from public.pockets p
      join public.pocket_entries e on e.pocket_id=p.id
      where p.list_id=p_list and p.currency=cur and not p.for_debt
        and e.occurred_on>=first_date and e.occurred_on<next_date;
      if saved<plan.savings then
        kind:='saving_gap';key:=kind||':'||prefix||first_date;
        data:=jsonb_build_object('currency',cur,'amountCents',plan.savings-saved);
        return next;
      end if;
    end if;
  end if;

  if p_savings then
    return query
    select 'goal:'||p.id||':'||p.target,'goal'::text,
      jsonb_build_object('currency',cur,'amountCents',p.target,'name',p.name)
    from public.pockets p
    cross join lateral (
      select p.opening+sum(e.amount) balance,
        p.opening+coalesce(sum(e.amount) filter(where e.created_at<greatest(p_since,now()-interval '24 hours')),0) prior_balance
      from public.pocket_entries e where e.pocket_id=p.id
    ) s
    where p.list_id=p_list and p.currency=cur and p.target is not null and not p.for_debt
      and s.balance>=p.target and s.prior_balance<p.target;
  end if;
  if p_credit then
    return query
    select 'credit_due:'||prefix||r.next_run,'credit_due'::text,
      jsonb_build_object('currency',cur,'amountCents',(sum(r.amount)*100)::bigint,'count',count(*),'days',r.next_run-d)
    from public.recurring_transactions r
    left join public.credit_plans c on r.id=c.rule_id and r.list_id=c.list_id and c.currency=cur
    where r.list_id=p_list and r.currency=cur and r.kind='expense'
      and r.next_run between d+1 and d+2 and (r.end_date is null or r.next_run<=r.end_date)
      and (r.credit_reminder or c.principal>(select coalesce(sum(x.capital),0)
        from public.credit_activity(p_list,cur,d) x where x.credit=c.name))
    group by r.next_run;
    return query
    select 'credit_review:'||prefix||x.day,'credit_review'::text,
      jsonb_build_object('currency',cur,'amountCents',(sum(x.paid)*100)::bigint,'count',count(*))
    from public.credit_activity(p_list,cur,d) x join public.transactions t on t.id=x.tx
    where x.automatic and x.capital is null and x.day>=d-1 and t.created_at>=p_since
    group by x.day;
  end if;
end $$;
revoke all on function private.plan_alerts(uuid,timestamp,timestamptz,boolean,boolean,boolean) from public,anon,authenticated;

create or replace function public.push_due(p_secret text)
returns table (
  user_id uuid,
  key text,
  kind text,
  locale text,
  hide_amounts boolean,
  data jsonb,
  subscriptions jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_secret is null or p_secret is distinct from (select c.dispatch_secret from private.push_config c) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with users as (
    select
      p.id,
      p.locale,
      p.notify_hide_amounts,
      p.notify_recurring,p.notify_pay_period,p.notify_savings,p.notify_credit,
      p.notify_month_close,
      p.daily_reminder_at,
      public.local_now(p.time_zone) as local_now,
      (select min(s.created_at) from public.push_subscriptions s where s.user_id = p.id) as subscribed_at,
      (select jsonb_agg(jsonb_build_object(
          'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.push_subscriptions s where s.user_id = p.id) as subs,
      -- La lista activa: la primera de las suyas (como en la app).
      (select l.id from public.lists l
        join public.list_members m on m.list_id = l.id and m.user_id = p.id
        order by l.created_at limit 1) as list_id
    from public.profiles p
    where exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  ),
  candidates as (
    -- Recurrentes generados en el último día (y después de suscribirse).
    select u.id as user_id, 'recurring:' || t.id as key, 'recurring' as kind,
      jsonb_build_object(
        'note', t.note,
        'emoji', c.emoji,
        'amountCents', (t.amount * 100)::bigint,
        'currency', t.currency
      ) as data
    from users u
    join public.transactions t on t.list_id = u.list_id
    left join public.categories c on c.id = t.category_id
    where u.notify_recurring
      and t.recurring_id is not null
      and t.created_at > now() - interval '1 day'
      and t.created_at >= u.subscribed_at
      and not (u.notify_credit and exists (
        select from public.credit_allocations a where a.transaction_id=t.id and a.automatic
      ))

    union all
    select u.id,a.key,a.kind,a.data from users u
    cross join lateral private.plan_alerts(u.list_id,u.local_now,u.subscribed_at,
        u.notify_pay_period,u.notify_savings,u.notify_credit) a
    where a.kind<>'period_low' or not exists (
      select from public.notification_log n where n.user_id=u.id
        and n.key=replace(a.key,'period_low:','period_limit:')
    )

    union all
    -- Recordatorio: en la hora siguiente a la elegida, si hoy no anotó nada.
    select u.id, 'daily:' || to_char(u.local_now, 'YYYY-MM-DD'), 'daily', '{}'::jsonb
    from users u
    where u.daily_reminder_at is not null
      and u.local_now::time >= u.daily_reminder_at
      and u.local_now < u.local_now::date + u.daily_reminder_at + interval '1 hour'
      and not exists (
        select 1 from public.transactions t
        where t.list_id = u.list_id
          and t.recurring_id is null
          and t.occurred_on = u.local_now::date
      )

    union all
    -- Cierre de mes: el día 1 entre las 9:00 y las 12:00.
    select u.id, 'month:' || to_char(u.local_now - interval '1 month', 'YYYY-MM'), 'month',
      jsonb_build_object(
        'month', to_char(u.local_now - interval '1 month', 'YYYY-MM'),
        'spentCents', private.spent_cents(
          u.list_id,
          date_trunc('month', u.local_now - interval '1 month')::date,
          date_trunc('month', u.local_now)::date),
        'previousSpentCents', private.spent_cents(
          u.list_id,
          date_trunc('month', u.local_now - interval '2 months')::date,
          date_trunc('month', u.local_now - interval '1 month')::date),
        'currency', (select l.currency from public.lists l where l.id = u.list_id)
      )
    from users u
    where u.notify_month_close
      and extract(day from u.local_now) = 1
      and extract(hour from u.local_now) between 9 and 11
  ),
  claimed as (
    insert into public.notification_log (user_id, key)
    select c.user_id, c.key from candidates c
    on conflict do nothing
    returning notification_log.user_id, notification_log.key
  )
  select c.user_id, c.key, c.kind, u.locale, u.notify_hide_amounts, c.data, u.subs
  from candidates c
  join claimed k on k.user_id = c.user_id and k.key = c.key
  join users u on u.id = c.user_id;
end;
$$;

notify pgrst,'reload schema';
