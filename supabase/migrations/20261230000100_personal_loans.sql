-- Private personal cash flows in minor units, separate from category spending.
create table private.personal_loans (
 id uuid primary key, owner_id uuid not null references auth.users on delete cascade,
 list_id uuid not null references public.lists on delete cascade,
 currency text not null, person text not null check(length(trim(person)) between 1 and 80),
 borrowed boolean not null, principal bigint not null check(principal between 1 and 999999999999),
 opened date not null, due date, check(due is null or due>=opened)
);
create index personal_owner on private.personal_loans(owner_id,list_id,currency);
create table private.personal_payments (
 id uuid primary key, loan uuid not null references private.personal_loans on delete cascade,
 paid date not null, cents bigint not null check(cents>0)
);
create index personal_payment on private.personal_payments(loan);
revoke all on private.personal_loans,private.personal_payments from public,anon,authenticated;

create function public.personal_snapshot(p_list uuid,p_currency text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(l)-'owner_id'-'list_id'-'currency' ||
 jsonb_build_object('payments',coalesce((select jsonb_agg(jsonb_build_object('paid',p.paid,'cents',p.cents) order by paid)
 from private.personal_payments p where p.loan=l.id),'[]'::jsonb)) order by due,opened desc),'[]'::jsonb)
 from private.personal_loans l where owner_id=auth.uid() and list_id=p_list and currency=p_currency and public.is_list_member(p_list)
$$;

create function public.personal_entry(p_list uuid,p_currency text,p_id uuid,p_day date,p_cents bigint,
 p_person text,p_borrowed boolean,p_due date default null,p_loan uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare l private.personal_loans;
begin
 if auth.uid() is null or not exists(select from public.lists where id=p_list and currency=p_currency and public.is_list_member(id))
 or p_day is null or p_day not between current_date-1 and current_date+1 then raise exception 'Invalid scope'; end if;
 if p_loan is null then
   insert into private.personal_loans values(p_id,auth.uid(),p_list,p_currency,p_person,p_borrowed,p_cents,p_day,p_due)
   on conflict do nothing;
   if not exists(select from private.personal_loans where id=p_id and owner_id=auth.uid() and list_id=p_list and currency=p_currency
    and principal=p_cents and person=p_person and borrowed=p_borrowed and due is not distinct from p_due and opened=p_day)
    then raise exception 'Invalid retry'; end if;
 else
   select * into strict l from private.personal_loans where id=p_loan and owner_id=auth.uid() and list_id=p_list
    and currency=p_currency and person=p_person and borrowed=p_borrowed and opened<=p_day for update;
   if exists(select from private.personal_payments where id=p_id and loan=l.id and cents=p_cents and paid=p_day) then return; end if;
   if p_cents>l.principal-(select coalesce(sum(cents),0) from private.personal_payments where loan=l.id)
    then raise exception 'Overpayment'; end if;
   insert into private.personal_payments values(p_id,l.id,p_day,p_cents);
 end if;
end $$;
revoke all on function public.personal_snapshot(uuid,text),public.personal_entry(uuid,text,uuid,date,bigint,text,boolean,date,uuid) from public,anon;
grant execute on function public.personal_snapshot(uuid,text),public.personal_entry(uuid,text,uuid,date,bigint,text,boolean,date,uuid) to authenticated;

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
    select u.id,'personal:'||l.id||':'||u.local_now::date,'personal',
      jsonb_build_object('tomorrow',l.due>u.local_now::date,'borrowed',l.borrowed,
        'amountCents',l.principal-p.total,'currency',l.currency)
    from users u join private.personal_loans l on l.owner_id=u.id and l.list_id=u.list_id
    cross join lateral (select coalesce(sum(cents),0) total from private.personal_payments where loan=l.id) p
    where u.notify_credit and l.due between u.local_now::date and u.local_now::date+1
      and extract(hour from u.local_now) between 9 and 20 and p.total<l.principal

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
