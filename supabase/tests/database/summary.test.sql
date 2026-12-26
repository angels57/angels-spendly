begin;
create extension if not exists pgtap with schema extensions;
select plan(7);
insert into auth.users (id,email) values
 ('20000000-0000-4000-8000-000000000001','summary@example.test'),
 ('20000000-0000-4000-8000-000000000002','summary-other@example.test');

create function pg_temp.test_summary() returns setof text language plpgsql as $$
declare
  v_list uuid;
  v_category uuid;
  v_from date := '2026-12-01';
  v_to date := '2027-01-01';
begin
  select id into strict v_list from public.lists where owner_id = auth.uid();
  select id into v_category from public.categories where list_id = v_list and kind = 'expense' limit 1;
  insert into public.transactions(list_id,category_id,amount,currency,occurred_on,created_at,note)
    select v_list,v_category,1,'COP',v_from,now(),case when i=1 then 'Sale 50%_' else 'Sale 500' end
    from generate_series(1,1001) i;
  insert into public.transactions(list_id,amount,currency,kind,occurred_on,created_at)
    values (v_list,3,'USD','income',v_from,now()), (v_list,4,'COP','expense',v_to,now());

  return query select is(sum(total_cents),100100::numeric,'incluye todo el mes')
    from public.transaction_summary(v_list,v_from,v_to,null,null) where currency='COP';
  return query select is(sum(total_cents),300::numeric,'ingreso USD sin categoría')
    from public.transaction_summary(v_list,v_from,v_to,null,'none') where currency='USD' and kind='income';
  return query select is(sum(transaction_count),1001::numeric,'cuenta toda la categoría')
    from public.transaction_summary(v_list,v_from,v_to,null,v_category::text);
  return query select is(sum(total_cents),100::numeric,'búsqueda literal e insensible a mayúsculas')
    from public.transaction_summary(v_list,v_from,v_to,'sale 50%_',v_category::text);
  return query select is(count(*),0::bigint,'respeta límite inferior')
    from public.transaction_summary(v_list,v_from+1,v_to);
  return query select is(count(distinct id),1002::bigint,'21 páginas sin duplicados')
    from generate_series(0,20) p cross join lateral (
      select id from public.transactions where list_id=v_list and occurred_on>=v_from and occurred_on<v_to
      order by occurred_on desc,created_at desc,id desc limit 50 offset p*50
    ) page;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  return query select is(count(*),0::bigint,'RLS oculta el resumen ajeno')
    from public.transaction_summary(v_list,v_from,v_to);
end;
$$;
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select * from pg_temp.test_summary();
select * from finish();
rollback;
