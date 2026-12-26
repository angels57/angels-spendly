begin;
create extension if not exists pgtap with schema extensions;
select plan(5);
insert into auth.users(id,email) values ('70000000-0000-4000-8000-000000000001','dispatch@example.test');
insert into public.push_subscriptions(user_id,endpoint,p256dh,auth)
 values ('70000000-0000-4000-8000-000000000001','https://example.test/device','test','test');
update public.profiles set daily_reminder_at = public.local_now(time_zone)::time, notify_month_close = false
where id = '70000000-0000-4000-8000-000000000001';
update private.push_config set dispatch_secret = 'test-local', dispatch_url = null;
set local role anon;
select throws_ok($$select * from public.push_due('invalid')$$,'42501','forbidden','secreto incorrecto');
select is((select count(*) from public.push_due('test-local') where kind='daily' and user_id='70000000-0000-4000-8000-000000000001'),1::bigint,'aviso diario');
select is((select count(*) from public.push_due('test-local') where kind='daily' and user_id='70000000-0000-4000-8000-000000000001'),0::bigint,'sin repetición');
reset role;
delete from private.push_config;
set local role anon;
select throws_ok($$select * from public.push_due('invalid')$$,'42501','forbidden','sin configuración no se puede enviar');
select throws_ok($$select public.push_forget('invalid','{}')$$,'42501','forbidden','sin configuración no se puede borrar');
reset role;
select * from finish();
rollback;
