begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
insert into auth.users(id,email) values(gen_random_uuid(),'offline-sql@example.test');
do $$
declare
  a record;
  friday date := date_trunc('week',current_date)::date-3;
  loan uuid := gen_random_uuid();
  tx uuid := gen_random_uuid();
  base jsonb;
  opening jsonb;
  payment jsonb;
  expense jsonb;
begin
  select m.user_id,l.id,l.currency into strict a from public.list_members m join public.lists l on m.list_id=l.id order by l.created_at limit 1;
  perform set_config('request.jwt.claim.sub',a.user_id::text,true);
  base := jsonb_build_object('day',friday,'createdAt',1,'scope',jsonb_build_object('userId',a.user_id,'listId',a.id,'currency',a.currency));
  opening := base || jsonb_build_object('type','loan','id',loan,'input',jsonb_build_object('person','Ana','borrowed',true,'cents',50000,'due',friday+1));
  assert public.offline_accept(opening)='accepted';
  assert public.offline_accept(opening)='duplicate';
  assert public.offline_accept(jsonb_set(opening,'{input,cents}','50001'))='conflict';
  assert (select opened=friday from private.personal_loans where id=loan);
  payment := base || jsonb_build_object('day',friday+3,'type','loan','id',gen_random_uuid(),'input',
    jsonb_build_object('person','Ana','borrowed',true,'loan',loan,'cents',30000));
  assert public.offline_accept(payment || jsonb_build_object('day',friday-1))='conflict';
  assert public.offline_accept(payment)='accepted';
  assert public.offline_accept(payment)='duplicate';
  assert public.offline_accept(payment || jsonb_build_object('id',gen_random_uuid()))='conflict';
  assert (select count(*)=1 and sum(cents)=30000 from private.personal_payments p where p.loan=(opening->>'id')::uuid);
  expense := base || jsonb_build_object('id',tx,'type','tx','source','manual','input',
    jsonb_build_object('kind','expense','currency',a.currency,'amountCents',10000,'note','Mercado','categoryId',null,'date',friday-1));
  assert public.offline_accept(expense)='accepted';
  assert public.offline_accept(expense)='duplicate';
  assert public.offline_accept(jsonb_set(expense,'{input,amountCents}','10001'))='conflict';
  assert (select count(*)=1 and sum(amount)=100 and min(occurred_on)=friday-1 from public.transactions where id=tx);
  assert (select count(*)=3 from private.offline_receipts where user_id=a.user_id and operation->>'createdAt'='1');
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  assert public.offline_accept(expense)='forbidden';
end $$;
-- Un assert fallido aborta la transacción y deja el plan incompleto.
select pass('offline operations keep their contract');
select * from finish();
rollback;
