begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
set local request.jwt.claim.sub='73000000-0000-4000-8000-000000000012';
insert into auth.users(id,email) values(auth.uid(),'agenda@example.test');
select set_config('test.list',(select id::text from public.lists where owner_id=auth.uid()),true);
set local role authenticated;
insert into public.recurring_transactions(id,list_id,amount,currency,note,frequency,start_date,next_run)
values('73000000-0000-4000-8000-0000000000c1',current_setting('test.list')::uuid,100,'COP','Semanal','weekly','2026-10-01','2026-10-01');

create function pg_temp.pay(due date) returns boolean language sql as $$
  select public.agenda_pay(current_setting('test.list')::uuid,'73000000-0000-4000-8000-0000000000c1',due,'2026-10-20',10000,'COP') $$;
create function pg_temp.next_run() returns date language sql as $$
  select next_run from public.recurring_transactions where id='73000000-0000-4000-8000-0000000000c1' $$;

select is(count(*),11::bigint,'every unpaid installment is due, not only five')
from public.home_dues(current_setting('test.list')::uuid,'COP','2026-12-11');

select pg_temp.pay('2026-10-01'),pg_temp.pay('2026-10-08'),pg_temp.pay('2026-10-15');
create temp table saved as select agenda_due due,to_jsonb(t) j from public.transactions t where recurring_id is not null;
create function pg_temp.undo(due date) returns void language sql as $$
  select public.restore_transaction(j) from saved where saved.due=undo.due $$;
select is(pg_temp.next_run(),'2026-10-22'::date,'three installments paid');

delete from public.transactions where agenda_due='2026-10-15';
select is(pg_temp.next_run(),'2026-10-15'::date,'deleting the last payment reopens it');
delete from public.transactions where agenda_due='2026-10-01';
select is(pg_temp.next_run(),'2026-10-01'::date,'deleting an earlier payment reopens it');
select results_eq($$select day from public.home_dues(current_setting('test.list')::uuid,'COP','2026-10-22')$$,
 $$select * from (values('2026-10-01'::date),('2026-10-15'::date)) v$$,'a paid installment in between is not due');

select ok(pg_temp.pay('2026-10-01'),'the reopened installment can be paid');
select is(pg_temp.next_run(),'2026-10-15'::date,'paying skips installments already covered');
delete from public.transactions where recurring_id is not null;
select is(pg_temp.next_run(),'2026-10-01'::date,'deleting everything reopens the first');

select lives_ok($$select pg_temp.undo('2026-10-08')$$,'undo');
select is(pg_temp.next_run(),'2026-10-01'::date,'undo keeps an earlier unpaid installment pending');
select lives_ok($$select pg_temp.undo('2026-10-01')$$,'undo another payment made the same day');
select is(pg_temp.next_run(),'2026-10-15'::date,'undo covers its installment again');
select results_eq($$select agenda_due from public.transactions where recurring_id is not null order by 1$$,
 $$select * from (values('2026-10-01'::date),('2026-10-08'::date)) v$$,'undo keeps the installment date');
select * from finish();
rollback;
