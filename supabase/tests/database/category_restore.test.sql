begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'owner-undo@example.test'),
  ('40000000-0000-4000-8000-000000000002', 'other-undo@example.test');

create function pg_temp.test_undo() returns setof text language plpgsql as $$
declare
  v_list uuid;
  v_category uuid;
  v_other uuid;
  v_rule uuid;
  v_reassigned uuid;
  v_token uuid;
begin
  select id into strict v_list from public.lists where owner_id = auth.uid();
  select id into strict v_category from public.categories where list_id = v_list and kind = 'income';
  select id into v_other from public.categories where list_id = v_list and kind = 'expense' limit 1;

  insert into public.transactions (list_id, category_id, amount, currency)
    select v_list, v_category, 1, 'COP' from generate_series(1, 1001);
  insert into public.transactions (list_id, category_id, amount, currency)
    values (v_list, v_category, 2, 'COP') returning id into v_reassigned;
  insert into public.recurring_transactions (list_id, category_id, amount, currency, start_date, next_run)
    values (v_list, v_category, 25, 'COP', current_date, current_date) returning id into v_rule;
  update public.categories set kind = 'expense' where id = v_category;

  v_token := public.delete_category_with_undo(v_category);
  return query select is(count(*), 0::bigint, 'elimina la categoría') from public.categories where id = v_category;
  update public.transactions set category_id = v_other where id = v_reassigned;

  perform set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
  return query select is(count(*), 0::bigint, 'oculta el token') from public.category_undo where token = v_token;
  return query select throws_ok(format('select public.restore_category(%L)', v_token),
    'P0001', 'invalid undo token', 'rechaza otro usuario');
  perform set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);

  perform public.restore_category(v_token);
  return query select is(count(*), 1001::bigint, 'restaura todas') from public.transactions where category_id = v_category;
  return query select is(count(*), 1001::bigint, 'conserva ingresos') from public.transactions
    where category_id = v_category and kind = 'income';
  return query select is(category_id, v_other, 'respeta reasignación') from public.transactions where id = v_reassigned;
  return query select is(category_id, v_category, 'restaura regla') from public.recurring_transactions where id = v_rule;
  return query select is(kind::text, 'income', 'conserva tipo de regla') from public.recurring_transactions where id = v_rule;
  return query select throws_ok(format('select public.restore_category(%L)', v_token),
    'P0001', 'invalid undo token', 'rechaza segundo uso');
  perform public.delete_category_with_undo(v_category);
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
select * from pg_temp.test_undo();
reset role;
update public.category_undo set expires_at = now() - interval '1 minute'
  where user_id = '40000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok(format('select public.restore_category(%L)', token),
  'P0001', 'invalid undo token', 'rechaza token vencido') from public.category_undo;
select * from finish();
rollback;
