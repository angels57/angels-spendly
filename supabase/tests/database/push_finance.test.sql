begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into auth.users (id, email) values
  ('60000000-0000-4000-8000-000000000001', 'push-finance@example.test');

create function pg_temp.test_push_finance() returns setof text language plpgsql as $$
declare
  v_list uuid;
  v_category uuid;
  v_today date;
begin
  select public.local_now(time_zone)::date into strict v_today from public.profiles where id = auth.uid();
  select id into strict v_list from public.lists where owner_id = auth.uid();
  select id into v_category from public.categories where list_id = v_list and kind = 'income' limit 1;
  insert into public.push_subscriptions (endpoint, p256dh, auth)
    values ('https://push.example.test/finance', 'key', 'auth');
  update public.lists set currency = 'COP' where id = v_list;
  insert into public.transactions (list_id, category_id, amount, currency, occurred_on)
    values (v_list, v_category, 300, 'USD', v_today);
  update public.categories set kind = 'expense' where id = v_category;
  insert into public.budgets (list_id, category_id, amount, currency) values
    (v_list, v_category, 1000, 'COP'), (v_list, v_category, 100, 'USD');
  insert into public.transactions (list_id, category_id, amount, currency, occurred_on) values
    (v_list, v_category, 800, 'COP', v_today), (v_list, v_category, 80, 'USD', v_today);

  return query select is(count(*), 0::bigint, 'no avisa con una moneda inactiva')
    from public.push_budget_alert(v_category, v_today, 'USD');
  return query select is(data->>'threshold', '80', 'usa el presupuesto COP')
    from public.push_budget_alert(v_category, v_today, 'COP');
  update public.lists set currency = 'USD' where id = v_list;
  return query select is(data->>'spentCents', '8000', 'avisa en USD sin sumar ingresos ni COP')
    from public.push_budget_alert(v_category, v_today, 'USD');
  return query select is(count(*), 0::bigint, 'no repite el aviso USD')
    from public.push_budget_alert(v_category, v_today, 'USD');
  insert into public.transactions (list_id, category_id, amount, currency, occurred_on)
    values (v_list, v_category, 20, 'USD', v_today);
  return query select is(data->>'threshold', '100', 'avisa al alcanzar el presupuesto')
    from public.push_budget_alert(v_category, v_today, 'USD');
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select * from pg_temp.test_push_finance();
reset role;
select is(private.spent_cents(l.id, current_date - 2, current_date + 3), 10000::bigint,
  'el cierre mensual usa el tipo histórico y la moneda activa')
from public.lists l where l.owner_id = auth.uid();
select * from finish();
rollback;
