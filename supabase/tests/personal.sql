begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
insert into auth.users(id,email) values(gen_random_uuid(),'personal-sql@example.test');
do $$
declare
 a record;
 loan uuid:=gen_random_uuid();
 payment uuid:=gen_random_uuid();
 result jsonb;
begin
 select m.user_id,l.id,l.currency into strict a from public.list_members m join public.lists l on m.list_id=l.id order by l.created_at limit 1;
 perform set_config('request.jwt.claim.sub',a.user_id::text,true);
 for i in 1..2 loop
 perform public.personal_entry(a.id,a.currency,loan,current_date,50000,'Juan',true,current_date+1);
 perform public.personal_entry(a.id,a.currency,payment,current_date,20000,'Juan',true,null,loan);
 end loop;
 select value into strict result from jsonb_array_elements(public.personal_snapshot(a.id,a.currency)) where value->>'id'=loan::text;
 assert public.personal_due(a.id,a.currency,loan,current_date);
 assert public.personal_due(a.id,a.currency,loan,current_date+1);
 -- Exercise the scheduled dispatch without sending any notifications.
 update public.profiles set notify_credit=true,time_zone=(select name from pg_timezone_names where extract(hour from now() at time zone name) between 9 and 20 and (now() at time zone name)::date=current_date limit 1) where id=a.user_id;
 insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values(a.user_id,'https://example.invalid/'||loan,'test','test');
 assert exists(select from public.push_due((select dispatch_secret from private.push_config)) d where d.key like 'personal:'||loan||':%' and d.data->>'amountCents'='30000');
 assert not exists(select from public.push_due((select dispatch_secret from private.push_config)) d where d.key like 'personal:'||loan||':%');
 assert jsonb_array_length(result->'payments')=1;
 begin
 perform public.personal_entry(a.id,a.currency,gen_random_uuid(),current_date,30001,'Juan',true,null,loan);
 raise exception 'should fail';
 exception when raise_exception then if sqlerrm<>'Overpayment' then raise; end if; end;
 perform public.personal_entry(a.id,a.currency,gen_random_uuid(),current_date,30000,'Juan',true,null,loan);
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 assert public.personal_snapshot(a.id,a.currency)='[]'::jsonb;
end $$;
-- Un assert fallido aborta la transacción y deja el plan incompleto.
select pass('personal loans keep their contract');
select * from finish();
rollback;
