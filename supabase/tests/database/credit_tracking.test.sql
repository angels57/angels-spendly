begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users(id,email) values('72000000-0000-4000-8000-000000000001','credit@example.test');
select set_config('test.list',(select id::text from public.lists where owner_id='72000000-0000-4000-8000-000000000001'),true);
insert into public.credit_plans(list_id,currency,name,principal,installment,rule_id)
values(current_setting('test.list')::uuid,'COP','Test',1000,200,'72000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='72000000-0000-4000-8000-000000000001';
insert into public.recurring_transactions(id,list_id,amount,currency,start_date,next_run)
values('72000000-0000-4000-8000-000000000002',current_setting('test.list')::uuid,200,'COP',current_date,current_date);
insert into public.transactions(id,list_id,amount,currency,occurred_on,recurring_id)
values(auth.uid(),current_setting('test.list')::uuid,200,'COP',current_date,'72000000-0000-4000-8000-000000000002');
create function pg_temp.assign(n numeric) returns boolean language sql as $$
select public.assign_credit(current_setting('test.list')::uuid,'COP','Test','72000000-0000-4000-8000-000000000001',200,n,false)
$$;
create function pg_temp.balance() returns numeric language sql as $$
select 1000-coalesce(sum(capital),0) from public.credit_activity(current_setting('test.list')::uuid,'COP',current_date)
$$;
select is(count(*),1::bigint,'linked automatically') from public.credit_allocations;
select is(pg_temp.balance(),1000::numeric,'no guessed capital');
select ok(not pg_temp.assign(201),'invalid split');
select ok(pg_temp.assign(150),'confirm');
select ok(pg_temp.assign(150),'retry');
select is(pg_temp.balance(),850::numeric,'only principal');
update public.transactions set amount=190 where id=auth.uid();
select is(pg_temp.balance(),1000::numeric,'changed amount invalidates');
delete from public.transactions where id=auth.uid();
select is(pg_temp.balance(),1000::numeric,'deleted');
insert into public.transactions(id,list_id,amount,currency,occurred_on,recurring_id)
values(auth.uid(),current_setting('test.list')::uuid,200,'COP',current_date,'72000000-0000-4000-8000-000000000002');
select is(pg_temp.balance(),850::numeric,'undo');
select is(count(*),1::bigint,'no duplicate expense') from public.transactions;
set local request.jwt.claim.sub='72000000-0000-4000-8000-000000000003';
select ok(not pg_temp.assign(130),'owner only');
select is(count(*),0::bigint,'no disclosure') from public.credit_allocations;
select * from finish();
rollback;
