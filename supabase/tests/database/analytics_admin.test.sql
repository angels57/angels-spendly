begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into auth.users(id,email) values
 ('a2000000-0000-4000-8000-000000000001','analytics-owner@example.test'),
 ('a2000000-0000-4000-8000-000000000002','analytics-admin@example.test');
delete from private.analytics_events;
-- El criterio de aceptación del plan: tres sesiones abren el registro. La 1
-- guarda por voz. La 2 falla tres veces y guarda a mano. La 3 queda pendiente.
create function pg_temp.session(n int,flow text[],release text default '1.9.0') returns void language sql as $$
 insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device)
 select 'a2000000-0000-4000-8000-000000000001',gen_random_uuid(),('c2000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
  gen_random_uuid(),i,'2027-03-05 12:00+00'::timestamptz+i*interval '1 second','/',
  case action when 'view' then 'page_view' when 'nav_home' then 'click' else 'flow' end,action,release,'es','mobile'
 from unnest(flow) with ordinality x(action,i)
$$;
select pg_temp.session(1,array['view','add_open','voice_start','voice_success','save_success']);
select pg_temp.session(2,array['view','add_open','voice_start','voice_failed','voice_start','voice_failed','voice_start','voice_failed','manual_start','save_success']);
select pg_temp.session(3,array['view','add_open','manual_start','save_pending']);

create function pg_temp.sum(extra text default null) returns jsonb language sql as $$
 select public.analytics_summary('2027-03-05 05:00+00','2027-03-06 05:00+00',extra,null,null) $$;
grant execute on function pg_temp.sum(text) to authenticated,anon;
set local role authenticated;
set local request.jwt.claim.sub='a2000000-0000-4000-8000-000000000002';
select is(public.analytics_is_admin(),false,'no role by default');
select throws_ok('select pg_temp.sum()','42501',null,'summary needs the role');
select throws_ok($$select public.analytics_sessions('2027-03-05','2027-03-06',null,null,null,null)$$,'42501',null,'sessions need the role');
select throws_ok($$select public.analytics_timeline('c2000000-0000-4000-8000-000000000001',-1)$$,'42501',null,'timeline needs the role');
select throws_ok($$insert into private.analytics_admins values(auth.uid())$$,'42501',null,'nobody grants it from a browser');
reset role;
insert into private.analytics_admins values('a2000000-0000-4000-8000-000000000002');
set local role authenticated;
select is(pg_temp.sum()-array['signals','releases','events','clicks','activeMs'],
 '{"sessions":3,"starts":3,"voice":2,"heard":1,"voiceSaved":1,"voiceFailures":3,"voiceFailedSessions":1,"manualAfterVoice":1,"saved":2,"pending":1,"saveFailures":0}','acceptance figures');
reset role;
select pg_temp.session(4,array['save_success','voice_success','voice_start','voice_failed','add_open']);
set local role authenticated;
select is((pg_temp.sum()->>'voice')::int,2,'out of order steps are not a funnel');
select is((pg_temp.sum()->>'voiceFailedSessions')::int,1,'failures outside the funnel do not inflate its rate');
select is((pg_temp.sum()->>'saved')::int,2,'a save before opening does not convert');
select is((pg_temp.sum()->>'starts')::int,4,'but it did open');
select is((pg_temp.sum('9.9.9')->>'starts')::int,0,'empty range');
reset role;
delete from private.analytics_events where session_id='c2000000-0000-4000-8000-000000000004';
-- La tercera sincroniza dentro de su sesión.
insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device)
values('a2000000-0000-4000-8000-000000000001',gen_random_uuid(),'c2000000-0000-4000-8000-000000000003',gen_random_uuid(),9,'2027-03-05 12:01+00','/','flow','save_success','1.9.0','es','mobile');
select pg_temp.session(5,array['add_open','save_success','save_success'],'2.0.0');
set local role authenticated;
select is(pg_temp.sum('1.9.0')->'saved','3','synced in the same session');
select is(pg_temp.sum('1.9.0')->'pending','0','nothing left pending');
select is((pg_temp.sum('2.0.0')->>'saved')::int,1,'one conversion per session at most');
select is(jsonb_path_query_array(pg_temp.sum(),'$.releases[*].release'),'["1.9.0","2.0.0"]','compared by version');
select is(public.analytics_sessions('2027-03-05','2027-03-06',null,null,null,null)::text like '%a2000000%',false,'no account identity');
select is(jsonb_array_length(public.analytics_timeline('c2000000-0000-4000-8000-000000000002',4)),6,'timeline after a position');
reset role;
delete from private.analytics_admins;
set local role authenticated;
select throws_ok('select pg_temp.sum()','42501',null,'revoked at once');
select * from finish();
rollback;
