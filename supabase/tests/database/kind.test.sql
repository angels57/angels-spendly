begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner-kind@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'other-kind@example.test');

create function pg_temp.test_kind() returns setof text language plpgsql as $$
declare
  v_list uuid;
  v_category uuid;
  v_rule uuid;
  v_id uuid;
begin
  select id into strict v_list from public.lists where owner_id = auth.uid();
  select id into strict v_category from public.categories where list_id = v_list and kind = 'income';

  insert into public.recurring_transactions (list_id, category_id, amount, currency, start_date, next_run)
    values (v_list, v_category, 25, 'COP', '2026-01-01', '2026-01-01') returning id into v_rule;
  perform public.generate_recurring(v_list, '2026-01-01');
  select id into strict v_id from public.transactions where recurring_id = v_rule;

  update public.categories set kind = 'expense' where id = v_category;
  return query select is(kind::text, 'income', 'cambiar la categoría conserva el historial')
    from public.transactions where id = v_id;
  perform public.generate_recurring(v_list, '2026-02-01');
  return query select is(kind::text, 'income', 'la regla prevalece sobre la categoría modificada')
    from public.transactions where recurring_id = v_rule and occurred_on = '2026-02-01';

  perform public.restore_transaction(jsonb_build_object(
    'id',gen_random_uuid(), 'list_id',v_list, 'category_id',v_category,
    'amount',25, 'currency','COP', 'source','manual','note','restore',
    'occurred_on','2026-01-01','kind','income'));
  return query select is(kind::text, 'income', 'deshacer conserva el tipo previo')
    from public.transactions where list_id = v_list and note = 'restore';

  perform public.restore_recurring(jsonb_build_object(
    'id',gen_random_uuid(), 'list_id',v_list, 'category_id',v_category,
    'amount',25, 'currency','COP','note','restore','frequency','monthly',
    'generated_count',0,'start_date','2027-01-01','next_run','2027-01-01','kind','income'), '{}');
  return query select is(kind::text, 'income', 'deshacer regla conserva el tipo previo')
    from public.recurring_transactions where list_id = v_list and note = 'restore';

  delete from public.categories where id = v_category;
  perform public.generate_recurring(v_list, '2026-03-01');
  return query select is(kind::text, 'income', 'conserva ingreso anterior al borrado')
    from public.transactions where id = v_id;
  select id into strict v_id from public.transactions where recurring_id = v_rule and occurred_on = '2026-03-01';
  return query select is(kind::text, 'income', 'conserva ingreso tras el borrado')
    from public.transactions where id = v_id;
  return query select is(public.generate_recurring(v_list, '2026-03-01'), 0, 'generación idempotente');

  insert into public.transactions (list_id, amount, currency) values (v_list, 1, 'COP') returning id into v_id;
  return query select is(kind::text, 'expense', 'gasto por defecto') from public.transactions where id = v_id;
  insert into public.transactions (list_id, amount, currency, kind)
    values (v_list, 1, 'COP', 'income') returning id into v_id;
  return query select is(kind::text, 'income', 'ingreso explícito sin categoría') from public.transactions where id = v_id;
  update public.transactions set category_id = (select id from public.categories where list_id = v_list limit 1)
    where id = v_id;
  return query select is(kind::text, 'expense', 'reasignar deriva el tipo') from public.transactions where id = v_id;

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
  return query select is(auth.uid()::text, '10000000-0000-4000-8000-000000000002', 'segundo usuario');
  return query select is(count(*), 0::bigint, 'no ve movimientos ajenos') from public.transactions where list_id = v_list;
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select * from pg_temp.test_kind();
select * from finish();
rollback;
