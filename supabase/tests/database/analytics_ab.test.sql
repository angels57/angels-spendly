begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
insert into auth.users(id,email) select ('a6000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'analytics-ab'||n||'@example.test' from generate_series(1,200) n;
insert into private.analytics_admins values('a6000000-0000-4000-8000-000000000001');
delete from private.analytics_experiments; delete from private.analytics_rules; update private.analytics_settings set rules_on=true;
-- Dos dispositivos por cuenta, con sugerencias permitidas. La 200 no las permite.
insert into private.analytics_preferences(owner,device,enabled,personalization)
select id,gen_random_uuid(),true,email<>'analytics-ab200@example.test' from auth.users,generate_series(1,2) where email like 'analytics-ab%';
create function pg_temp.act(n int) returns void language sql as $$ select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-'||lpad(n::text,12,'0'),true) $$;
grant execute on function pg_temp.act(int) to authenticated;

set local role authenticated;
select pg_temp.act(2);
select throws_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,14)$$,'42501',null,'start needs the role');
select throws_ok($$select public.analytics_experiment_stop(gen_random_uuid())$$,'42501',null,'stop needs the role');
select pg_temp.act(1);
select public.analytics_rule_save('r','{"n":1}',0);
select public.analytics_rule_publish('r',1);
select throws_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,14)$$,'PT409',null,'an active rule would contaminate the control');
select public.analytics_rule_activate('r',null,2);
select throws_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,6)$$,'23514',null,'at least 7 days');
select throws_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,29)$$,'23514',null,'at most 28 days');
select throws_ok($$select public.analytics_experiment_start('r',9,.5,.1,388,14)$$,'23503',null,'only a published version');
select lives_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,14)$$,'started');
select throws_ok($$select public.analytics_experiment_start('r',1,.5,.1,388,14)$$,'PT409',null,'one at a time per surface');
select throws_ok($$select public.analytics_rule_activate('r',1,3)$$,'PT409',null,'no release while it runs');
select isnt(public.analytics_rules_active()->0->>'experiment',null,'the rule arrives tied to its experiment');

create function pg_temp.draw(n int) returns text language plpgsql as $$ begin
 perform pg_temp.act(n);
 return public.analytics_experiment_assign((public.analytics_rules_active()->0->>'experiment')::uuid); end $$;
grant execute on function pg_temp.draw(int) to authenticated;
select is(pg_temp.draw(2),pg_temp.draw(2),'same account, second device, same group');
select is(pg_temp.draw(200),null,'without permission there is no group');
select is((select count(distinct pg_temp.draw(n))::int from generate_series(2,199) n),2,'both groups are used');
reset role;
select is((select count(*)::int from private.analytics_assignments),198,'one assignment per account');
select ok((select count(*) filter(where variant='A') between 60 and 138 from private.analytics_assignments),'close to half');

-- Una exposición por cuenta aunque llegue desde dos dispositivos.
set local role authenticated;
select pg_temp.act(3);
create function pg_temp.expose(n int) returns int language sql as $$
 select cardinality(public.analytics_ingest(d,1,jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'sessionId',gen_random_uuid(),'viewId',gen_random_uuid(),
  'seq',0,'at',now(),'route','/','kind','experiment','action','exposure','release','1.9.0','locale','es','device','mobile',
  'rule','r','ruleVersion',1,'experiment',public.analytics_rules_active()->0->>'experiment','variant','A')))) from (select public.analytics_get_preference(x) p,x d from unnest(current_setting('test.devices')::uuid[]) x) z where p is not null offset n limit 1 $$;
reset role;
select set_config('test.devices',(select array_agg(device)::text from private.analytics_preferences where owner='a6000000-0000-4000-8000-000000000003'),true);
set local role authenticated;
select is(pg_temp.expose(0)+pg_temp.expose(1),2,'both are acknowledged');
reset role;
select is((select count(*)::int from private.analytics_events where kind='experiment' and owner='a6000000-0000-4000-8000-000000000003'),1,'only one is stored');

update private.analytics_preferences set personalization=false where owner='a6000000-0000-4000-8000-000000000002';
set local role authenticated;
select is(pg_temp.draw(2),null,'revoking takes the account out');
select pg_temp.act(1);
select public.analytics_experiment_stop((public.analytics_rules_active()->0->>'experiment')::uuid);
select is(public.analytics_rules_active(),'[]','paused: everyone back to the usual interface');
select * from finish();
rollback;
