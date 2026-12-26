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
      p.notify_recurring,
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

/** Borra suscripciones que el servicio push dio por muertas (404/410). */
create or replace function public.push_forget(p_secret text, p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_secret is null or p_secret is distinct from (select c.dispatch_secret from private.push_config c) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end;
$$;
