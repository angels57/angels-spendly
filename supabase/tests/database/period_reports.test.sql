begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000005';
insert into auth.users(id,email) values(auth.uid(),'reports@example.test');
select set_config('test.list',(select id::text from public.lists where owner_id=auth.uid()),true);
set local role authenticated;
insert into public.pay_plans select list_id,'COP',15,31,100000,0,0,20000,0,17500,array[id]
from public.categories where list_id=current_setting('test.list')::uuid and kind='expense' limit 1;
update public.pay_plans set wants=19000 where list_id=current_setting('test.list')::uuid;
select is(count(*),1::bigint,'one snapshot per day') from public.plan_history;
select is(max(snapshot->>'wants'),'19000','captures final budget') from public.plan_history;
insert into public.transactions(list_id,amount,currency,occurred_on)
select current_setting('test.list')::uuid,n,c,d::date from (values(2,'COP','2027-02-14'),(3,'COP','2027-02-15'),(5,'COP','2027-02-27'),(8,'COP','2027-02-28'),(9,'USD','2027-02-25')) v(n,c,d);
insert into public.pockets(id,list_id,currency,name,opening) values(auth.uid(),current_setting('test.list')::uuid,'COP','Fund',30000);
select public.move_pocket(current_setting('test.list')::uuid,'COP',auth.uid(),gen_random_uuid(),5000,'2027-02-25');
select public.move_pocket(current_setting('test.list')::uuid,'COP',auth.uid(),gen_random_uuid(),-3000,'2027-02-26');
create function pg_temp.report() returns jsonb language sql as $$
 select public.period_activity(current_setting('test.list')::uuid,'COP','2027-02-15','2027-02-28')
$$;
select is(pg_temp.report()#>>'{rows,0,cents}','800','correct date boundaries');
select is(pg_temp.report()#>>'{rows,0,entries}','2','includes uncategorized');
select is(pg_temp.report()->>'foreignCount','1','other currencies excluded');
select is(pg_temp.report()->>'savings','2000','net only');
select is(pg_temp.report()->>'earliest','2027-02-14','first record');
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000006';
select is(count(*),0::bigint,'history isolated') from public.plan_history;
select is(pg_temp.report()->'rows','[]'::jsonb,'no cross-list totals');
select * from finish();
rollback;
