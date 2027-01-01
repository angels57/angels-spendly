begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users(id,email) select ('a7000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'analytics-ev'||n||'@example.test' from generate_series(1,400) n;
delete from private.analytics_experiments; delete from private.analytics_rules; delete from private.analytics_events;
insert into private.analytics_rules(id,draft,version) values('r','{}',1);
insert into private.analytics_rule_versions values('r',1,'{}');
-- Grupo A: cuentas impares. Cada escenario usa su propio experimento.
create function pg_temp.trial(a_saved int,b_saved int,b_failed int,exposed int default 200) returns uuid language plpgsql as $$
declare e uuid;
begin
 delete from private.analytics_events; delete from private.analytics_experiments;
 insert into private.analytics_experiments(rule,rule_version,baseline,min_effect,sample,starts_at,ends_at)
 values('r',1,.5,.1,150,'2027-03-01','2027-03-15') returning id into e;
 insert into private.analytics_assignments(experiment,owner,variant)
 select e,id,case when n%2=1 then 'A' else 'B' end from (select id,right(id::text,12)::int n from auth.users where email like 'analytics-ev%') u where n<=exposed*2;
 insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device,experiment,rule,rule_version,variant)
 select owner,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),0,'2027-03-05 12:00+00','/','experiment','exposure','1.9.0','es','mobile',e,'r',1,variant from private.analytics_assignments;
 insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device)
 select owner,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),1,'2027-03-05 12:00+00'::timestamptz+case when k<=ok then interval '9 minutes' else interval '11 minutes' end,'/','flow','save_success','1.9.0','es','mobile'
 from (select owner,row_number() over(partition by variant order by owner) k,case variant when 'A' then a_saved else b_saved end ok from private.analytics_assignments) x;
 insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device)
 select owner,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),2,'2027-03-05 12:05+00','/','flow','save_failed','1.9.0','es','mobile'
 from (select owner,row_number() over(order by owner) k from private.analytics_assignments where variant='B') x where k<=b_failed;
 return e;
end $$;
create function pg_temp.state() returns text language sql as $$ select status||coalesce(':'||reason,'') from private.analytics_experiments $$;

select pg_temp.trial(100,120,3);
select private.analytics_review('2027-03-06');
select is(pg_temp.state(),'running','1.5 points more errors: continues');
select private.analytics_review('2027-03-16 00:09+00');
select is(pg_temp.state(),'running','waits for late deliveries');
select private.analytics_review('2027-03-16 00:11+00');
select is(pg_temp.state(),'closed:ended','closed after the last window');
select is((select stats from private.analytics_experiments),
 '{"a":{"exposed":200,"saved":100,"errors":0},"b":{"exposed":200,"saved":120,"errors":3}}','saves after 10 minutes do not count');
delete from private.analytics_events;
select private.analytics_review('2027-03-17');
select is((select stats->'b'->>'saved' from private.analytics_experiments),'120','evaluated only once');

select pg_temp.trial(100,120,4);
select private.analytics_review('2027-03-06');
select is(pg_temp.state(),'paused:errors','2 points more errors: paused');
select private.analytics_review('2027-03-16 00:11+00');
select is(pg_temp.state(),'paused:errors','a paused one does not close');
update private.analytics_settings set rules_on=true;
select is(public.analytics_rules_active(),'[]','back to control');

select pg_temp.trial(50,50,90,99);
select private.analytics_review('2027-03-06');
select is(pg_temp.state(),'running','fewer than 100 per group does not pause');

insert into private.analytics_admins values('a7000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub='a7000000-0000-4000-8000-000000000001';
select is(public.analytics_experiments_admin()->0->'stats','{"a":{"exposed":99},"b":{"exposed":99}}','results stay hidden while it runs');
set local request.jwt.claim.sub='a7000000-0000-4000-8000-000000000002';
select throws_ok('select public.analytics_experiments_admin()','42501',null,'list needs the role');
reset role;
select is((select schedule from cron.job where jobname='analytics-review'),'20 * * * *','reviewed hourly');
select * from finish();
rollback;
