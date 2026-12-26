begin;
create extension if not exists pgtap with schema extensions;
select plan(15);
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000001';
insert into auth.users(id,email) values(auth.uid(),'plan-alerts@example.test');
update public.lists set currency='COP' where owner_id=auth.uid();
select set_config('test.list',(select id::text from public.lists where owner_id=auth.uid()),true);
insert into public.pay_plans select list_id,'COP',15,31,100000,0,0,20000,0,17500,array[id]
from public.categories where list_id=current_setting('test.list')::uuid and kind='expense' limit 1;
insert into public.transactions(list_id,category_id,amount,currency,occurred_on)
select list_id,categories[1],140,'COP','2027-02-20' from public.pay_plans where list_id=current_setting('test.list')::uuid;
create function pg_temp.alerts(at_time timestamp default '2027-02-27 10:00')
returns table(key text,kind text,data jsonb) language sql as $$
select * from private.plan_alerts(current_setting('test.list')::uuid,at_time,now()-interval '3 days',true,true,true)
$$;
select is(count(*),0::bigint,'quiet hours') from pg_temp.alerts('2027-02-27 20:00');
select is((select data->>'amountCents' from pg_temp.alerts() where kind='period_low'),'3500','20% remaining');
select is((select data->>'amountCents' from pg_temp.alerts() where kind='saving_gap'),'20000','short month');
select is(count(*),0::bigint,'new payday') from pg_temp.alerts('2027-02-28 10:00');
insert into public.pockets(id,list_id,currency,name,opening,target)
values(auth.uid(),current_setting('test.list')::uuid,'COP','Goal',10000,30000);
insert into public.pocket_entries(id,pocket_id,amount,occurred_on) values(gen_random_uuid(),auth.uid(),20000,'2027-02-24');
select is(count(*),1::bigint,'goal reached') from pg_temp.alerts() where kind='goal';
select is(count(*),0::bigint,'savings complete') from pg_temp.alerts() where kind='saving_gap';
insert into public.pocket_entries(id,pocket_id,amount,occurred_on) values(gen_random_uuid(),auth.uid(),-3000,'2027-02-25');
select is((select data->>'amountCents' from pg_temp.alerts() where kind='saving_gap'),'3000','net after withdrawal');
insert into public.recurring_transactions(id,list_id,amount,currency,start_date,next_run)
select gen_random_uuid(),current_setting('test.list')::uuid,n,'COP','2027-01-28','2027-02-28' from unnest(array[280,480]) n;
insert into public.credit_plans(list_id,currency,name,principal,installment,rule_id,tracking_from)
select list_id,currency,amount::text,4000,amount,id,'2027-01-01' from public.recurring_transactions where list_id=current_setting('test.list')::uuid;
select is((select (data->>'amountCents')::numeric from pg_temp.alerts('2027-02-26 09:00') where kind='credit_due'),76000::numeric,'grouped two days before');
insert into public.transactions(list_id,amount,currency,occurred_on,recurring_id)
select list_id,amount,currency,'2027-02-28',id from public.recurring_transactions where list_id=current_setting('test.list')::uuid;
select is((select data->>'count' from pg_temp.alerts('2027-02-28 10:00') where kind='credit_review'),'2','grouped pending principal');
update public.credit_allocations set capital=paid where list_id=current_setting('test.list')::uuid;
select is(count(*),0::bigint,'already confirmed') from pg_temp.alerts('2027-02-28 10:00') where kind='credit_review';
create or replace function public.local_now(p_time_zone text) returns timestamp language sql stable as $$select timestamp '2027-02-27 10:00'$$;
update private.push_config set dispatch_secret='local-only',dispatch_url=null;
insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values(auth.uid(),'https://example.test/alerts','local','local');
update public.profiles set notify_recurring=false where id=auth.uid();
select is(count(*),0::bigint,'disabled') from public.push_due('local-only') where user_id=auth.uid();
update public.profiles set notify_pay_period=true,notify_credit=true,notify_savings=true where id=auth.uid();
select is(count(*),3::bigint,'enabled alerts') from public.push_due('local-only') where user_id=auth.uid();
select is(count(*),0::bigint,'same tick deduplicated') from public.push_due('local-only') where user_id=auth.uid();
update public.transactions set amount=175 where list_id=current_setting('test.list')::uuid and recurring_id is null;
select is(count(*),1::bigint,'new threshold') from public.push_due('local-only') where user_id=auth.uid() and kind='period_limit';
insert into public.recurring_transactions(list_id,amount,currency,start_date,next_run,end_date,credit_reminder)
values(current_setting('test.list')::uuid,1043,'COP','2027-01-27','2027-02-27','2027-02-27',true);
select is((select (data->>'amountCents')::numeric from pg_temp.alerts('2027-02-25 09:00') where kind='credit_due'),104300::numeric,'standalone final payment');
select * from finish();
rollback;
