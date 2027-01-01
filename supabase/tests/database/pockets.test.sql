begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users(id,email) values ('71000000-0000-4000-8000-000000000001','pockets@example.test');
set local role authenticated;
set local request.jwt.claim.sub='71000000-0000-4000-8000-000000000001';
select set_config('test.list',(select id::text from public.lists limit 1),true);
insert into public.pockets(id,list_id,currency,name,opening)
values(auth.uid(),current_setting('test.list')::uuid,'COP','Reserva',100);
create function pg_temp.move(n bigint,req integer) returns boolean language sql as $$
select public.move_pocket(current_setting('test.list')::uuid,'COP','71000000-0000-4000-8000-000000000001',
 ('72000000-0000-4000-8000-00000000000'||req)::uuid,n,current_date)
$$;
select ok(pg_temp.move(200,1),'deposit');
select ok(pg_temp.move(200,1),'retry');
select ok(not pg_temp.move(-301,2),'overdraft');
select ok(pg_temp.move(-50,3),'withdrawal');
select is(balance,250::bigint,'balance includes opening')
from public.pocket_summary(current_setting('test.list')::uuid,'COP',current_date,current_date+1);
select is(net,150::bigint,'period excludes opening')
from public.pocket_summary(current_setting('test.list')::uuid,'COP',current_date,current_date+1);
set local request.jwt.claim.sub='71000000-0000-4000-8000-000000000002';
select ok(not pg_temp.move(1,4),'unauthorized write');
select is(count(*),0::bigint,'private entries') from public.pocket_entries;
select * from finish();
rollback;
