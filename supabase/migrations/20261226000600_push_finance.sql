-- Gasto de una lista en su moneda principal, entre dos fechas [from, to).
create or replace function private.spent_cents(p_list_id uuid, p_from date, p_to date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum((t.amount * 100)::bigint), 0)
  from public.transactions t
  join public.lists l on l.id = t.list_id
  where t.list_id = p_list_id
    and t.currency = l.currency
    and t.kind = 'expense'
    and t.occurred_on >= p_from
    and t.occurred_on < p_to;
$$;

-- Avisos de presupuesto ---------------------------------------------------

/**
 * Tras guardar un gasto: si la categoría cruzó el 80 % o el 100 % de su
 * presupuesto este mes (hora local), reserva el aviso y lo devuelve con las
 * suscripciones del usuario. Corre con los permisos de quien llama (RLS):
 * solo ve sus listas, su perfil y sus suscripciones.
 */
drop function public.push_budget_alert(uuid, date);
create function public.push_budget_alert(p_category_id uuid, p_occurred_on date, p_currency text)
returns table (
  key text,
  kind text,
  locale text,
  hide_amounts boolean,
  data jsonb,
  subscriptions jsonb
)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_profile public.profiles;
  v_today date;
  v_month date;
  v_category public.categories;
  v_budget bigint;
  v_spent bigint;
  v_threshold int;
  v_key text;
  v_subs jsonb;
begin
  select * into v_profile from public.profiles where id = (select auth.uid());
  if not found or not v_profile.notify_budget then return; end if;

  v_today := public.local_now(v_profile.time_zone)::date;
  v_month := date_trunc('month', v_today)::date;
  -- Solo gastos de este mes: corregir uno antiguo no avisa.
  if date_trunc('month', p_occurred_on)::date is distinct from v_month then return; end if;

  select * into v_category from public.categories
  where id = p_category_id and kind = 'expense';
  if not found then return; end if;

  select (b.amount * 100)::bigint into v_budget
  from public.budgets b
  join public.lists l on l.id = b.list_id and l.currency = b.currency
  where b.list_id = v_category.list_id and b.category_id = p_category_id
    and b.currency = p_currency;
  if v_budget is null or v_budget <= 0 then return; end if;

  select coalesce(sum((t.amount * 100)::bigint), 0) into v_spent
  from public.transactions t
  where t.list_id = v_category.list_id and t.category_id = p_category_id
    and t.currency = p_currency and t.kind = 'expense'
    and t.occurred_on >= v_month
    and t.occurred_on < (v_month + interval '1 month')::date;

  v_threshold := case
    when v_spent >= v_budget then 100
    when v_spent * 10 >= v_budget * 8 then 80
  end;
  if v_threshold is null then return; end if;

  select jsonb_agg(jsonb_build_object(
    'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
  into v_subs
  from public.push_subscriptions s where s.user_id = v_profile.id;
  if v_subs is null then return; end if;

  v_key := format('budget:%s:%s:%s:%s', v_threshold, p_category_id, p_currency, to_char(v_month, 'YYYY-MM'));
  insert into public.notification_log (user_id, key)
  values (v_profile.id, v_key)
  on conflict do nothing;
  if not found then return; end if;
  -- Saltar del 70 % al 105 % avisa una vez (100 %), no dos.
  if v_threshold = 100 then
    insert into public.notification_log (user_id, key)
    values (v_profile.id, format('budget:80:%s:%s:%s', p_category_id, p_currency, to_char(v_month, 'YYYY-MM')))
    on conflict do nothing;
  end if;

  return query select
    v_key,
    'budget'::text,
    v_profile.locale,
    v_profile.notify_hide_amounts,
    jsonb_build_object(
      'threshold', v_threshold,
      'categoryId', v_category.id,
      'emoji', v_category.emoji,
      'name', v_category.name,
      'spentCents', v_spent,
      'budgetCents', v_budget,
      'currency', p_currency
    ),
    v_subs;
end;
$$;

revoke execute on function public.push_budget_alert(uuid, date, text) from public, anon;
grant execute on function public.push_budget_alert(uuid, date, text) to authenticated;
