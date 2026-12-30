begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users(id,email) values ('73000000-0000-4000-8000-000000000001','offline-totals@example.test');
set local role authenticated;
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000001';
insert into public.pay_plans
select list_id,'COP',15,31,100,20,20,20,10,10,array[id] from public.categories where kind='expense' limit 1;
insert into public.transactions(list_id,category_id,amount,currency,occurred_on)
select c.list_id,c.id,t.amount,t.currency,t.day::date
from (select list_id,id from public.categories where kind='expense' limit 1) c
cross join (values (100,'COP','2027-01-01'),(50,'COP','2027-01-15'),(30,'USD','2027-01-16'),(40,'COP','2027-01-17')) t(amount,currency,day);
create temporary table result as select public.offline_home(id,'COP','2027-01-16','{}') as snapshot from public.lists;
select is(snapshot#>>'{month,expenses}','15000','month excludes other currencies and future entries') from result;
select is(snapshot#>>'{pay,expenses}','5000','current pay period') from result;
select is(value,'15000','month by category') from result,jsonb_each_text(snapshot->'spentThisMonth');
select is(snapshot#>>'{pay,income}','0','empty income') from result;
select * from finish();
rollback;
