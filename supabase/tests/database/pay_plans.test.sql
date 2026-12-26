begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users(id,email) values ('70000000-0000-4000-8000-000000000001','payplan@example.test');
set local role authenticated;
set local request.jwt.claim.sub='70000000-0000-4000-8000-000000000001';
insert into public.pay_plans
select list_id,'COP',15,31,100,20,20,20,10,10,array[id] from public.categories where kind='expense' limit 1;
select is(count(*),1::bigint,'owner can save') from public.pay_plans;
select throws_ok('update public.pay_plans set wants=200','23514',null,'reject over-allocation');
set local request.jwt.claim.sub='70000000-0000-4000-8000-000000000002';
select is(count(*),0::bigint,'other users cannot read plan') from public.pay_plans;
select * from finish();
rollback;
