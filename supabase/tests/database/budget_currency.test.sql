begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email) values
  ('50000000-0000-4000-8000-000000000001', 'budget@example.test');

create function pg_temp.test_budget_currency() returns setof text language plpgsql as $$
declare
  v_list uuid;
  v_category uuid;
  v_token uuid;
begin
  select id into strict v_list from public.lists where owner_id = auth.uid();
  select id into v_category from public.categories where list_id = v_list and kind = 'expense' limit 1;
  update public.lists set currency = 'COP' where id = v_list;
  insert into public.budgets (list_id, category_id, amount, currency)
    values (v_list, v_category, 500000, 'COP');
  update public.lists set currency = 'USD' where id = v_list;
  return query select is(count(*), 0::bigint, 'sin presupuesto activo en USD')
    from public.budgets b join public.lists l on l.id = b.list_id and l.currency = b.currency
    where b.category_id = v_category;
  insert into public.budgets (list_id, category_id, amount, currency)
    values (v_list, v_category, 100, 'USD')
    on conflict (list_id, category_id, currency) do update set amount = excluded.amount;
  update public.lists set currency = 'COP' where id = v_list;
  return query select is(amount, 500000::numeric, 'recupera COP') from public.budgets
    where category_id = v_category and currency = 'COP';
  v_token := public.delete_category_with_undo(v_category);
  perform public.restore_category(v_token);
  return query select is(amount, 500000::numeric, 'restaura COP') from public.budgets
    where category_id = v_category and currency = 'COP';
  return query select is(amount, 100::numeric, 'restaura USD') from public.budgets
    where category_id = v_category and currency = 'USD';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';
select * from pg_temp.test_budget_currency();
select * from finish();
rollback;
