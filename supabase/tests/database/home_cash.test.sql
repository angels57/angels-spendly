begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000009';
insert into auth.users(id,email) values(auth.uid(),'tasks@example.test');
select set_config('test.list',(select id::text from public.lists where owner_id=auth.uid()),true);
set local role authenticated;
insert into public.cash_checks values(auth.uid(),current_setting('test.list')::uuid,'COP','2026-12-27',192300000,0,0,0);
select is(count(*),1::bigint,'own balance') from public.cash_checks;
select is(public.home_flow(current_setting('test.list')::uuid,'COP','2026-12-27','2026-12-27'),0::bigint,'no income created');
insert into public.recurring_transactions(list_id,amount,currency,note,start_date,next_run,credit_reminder)
select current_setting('test.list')::uuid,v,'COP','test',d,d,credit from (values (1043000,date '2026-12-30',true),(480000,date '2026-12-31',true),(22000,date '2026-12-31',false)) x(v,d,credit);
select is(sum(cents),152300000::numeric,'pending credits include payday') from public.home_dues(current_setting('test.list')::uuid,'COP','2026-12-31');
select is(count(*),0::bigint,'currency isolation') from public.home_dues(current_setting('test.list')::uuid,'USD','2026-12-31');
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000011';
select is(count(*),0::bigint,'private') from public.cash_checks;
select is(count(*),0::bigint,'dues private') from public.home_dues(current_setting('test.list')::uuid,'COP','2026-12-31');
select * from finish();
rollback;
