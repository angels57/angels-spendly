begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
insert into auth.users(id,email) values
 ('a1000000-0000-4000-8000-000000000001','analytics-a@example.test'),
 ('a1000000-0000-4000-8000-000000000002','analytics-b@example.test');
create function pg_temp.ev(n int, at_time timestamptz default now(), extra jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('v',1,'id','b1000000-0000-4000-8000-'||lpad(n::text,12,'0'),
  'sessionId','c1000000-0000-4000-8000-000000000001','viewId','d1000000-0000-4000-8000-000000000001',
  'seq',n,'at',at_time,'route','/','kind','click','action','add_open','release','1.9.0','locale','es','device','mobile')||extra
$$;
grant execute on function pg_temp.ev(int,timestamptz,jsonb) to authenticated,anon;

set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000001';
select throws_ok($$select public.analytics_ingest(gen_random_uuid(),1,jsonb_build_array(pg_temp.ev(1)))$$,'42501',null,'no preference, no capture');
select is((public.analytics_set_preference('e1000000-0000-4000-8000-000000000001',true,false)->>'version')::int,1,'first opt-in');
select is(public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(1))),array['b1000000-0000-4000-8000-000000000001']::uuid[],'acknowledged');
select is(cardinality(public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(1)))),1,'duplicate acknowledged');
select is(cardinality(public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(2,now()-interval '3 days'),pg_temp.ev(3,now()+interval '2 days')))),2,'stale and future events are dropped for good');
select throws_ok($$select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,(select jsonb_agg(pg_temp.ev(n)) from generate_series(1,21) n))$$,'22023',null,'batch limit');
select throws_ok($$select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(4,now(),'{"action":"pague 500 a Ana"}')))$$,'23514',null,'codes only');
select throws_ok('select * from private.analytics_events','42501',null,'no direct reads');
select is((public.analytics_set_preference('e1000000-0000-4000-8000-000000000001',false,true)->>'version')::int,2,'revocation rotates the version');
select is(public.analytics_get_preference('e1000000-0000-4000-8000-000000000001')->>'personalization','false','personalization needs capture');
select throws_ok($$select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(5)))$$,'42501',null,'revoked');
select public.analytics_set_preference('e1000000-0000-4000-8000-000000000001',true,false);
select throws_ok($$select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(5)))$$,'42501',null,'events from before the revocation stay out');

set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000002';
select is(public.analytics_get_preference('e1000000-0000-4000-8000-000000000001'),null,'another account has its own preference');
select public.analytics_set_preference('e1000000-0000-4000-8000-000000000001',true,false);
select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,jsonb_build_array(pg_temp.ev(1)));
set local role anon;
select throws_ok($$select public.analytics_ingest('e1000000-0000-4000-8000-000000000001',1,'[]')$$,'42501',null,'anonymous');
reset role;
select is(count(*),2::bigint,'one row per owner and id') from private.analytics_events where id='b1000000-0000-4000-8000-000000000001';

-- Consolidación y purga, con una hora fija.
delete from private.analytics_events;
insert into private.analytics_events(owner,id,session_id,view_id,seq,at,received_at,route,kind,action,release,locale,device)
select 'a1000000-0000-4000-8000-000000000001',gen_random_uuid(),'c1000000-0000-4000-8000-000000000001',gen_random_uuid(),n,t,t,'/','click','add_open','1.9.0','es','mobile'
from unnest(array['2027-03-09 04:59+00','2027-03-09 05:00+00','2027-03-09 06:00+00','2027-02-08 07:00+00','2027-02-08 06:59:59+00']::timestamptz[]) with ordinality x(t,n);
select private.analytics_maintain('2027-03-10 07:00+00');
select private.analytics_maintain('2027-03-10 07:00+00');
select results_eq($$select day,events from private.analytics_daily order by day$$,$$select * from (values('2027-03-08'::date,1::bigint),('2027-03-09'::date,2::bigint)) v$$,'Bogota days, idempotent');
select is(count(*),1::bigint,'30 days kept, older purged') from private.analytics_events where at<'2027-03-01';
insert into private.analytics_daily values('2026-03-09','/','click','add_open','1.0.0','mobile',1,1),('2026-03-10','/','click','add_open','1.0.0','mobile',1,1);
select private.analytics_maintain('2027-03-10 07:00+00');
select is(min(day),'2026-03-10'::date,'12 months of totals') from private.analytics_daily;
select is(count(*),0::bigint,'totals carry no identifiers') from information_schema.columns
 where table_schema='private' and table_name='analytics_daily' and data_type='uuid';
select * from finish();
rollback;
