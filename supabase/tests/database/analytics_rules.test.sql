begin;
create extension if not exists pgtap with schema extensions;
select plan(21);
insert into auth.users(id,email) values
 ('a4000000-0000-4000-8000-000000000001','analytics-rules@example.test'),
 ('a4000000-0000-4000-8000-000000000002','analytics-other@example.test');
insert into private.analytics_admins values('a4000000-0000-4000-8000-000000000001');
delete from private.analytics_rules;
update private.analytics_settings set rules_on=false;

set local role authenticated;
set local request.jwt.claim.sub='a4000000-0000-4000-8000-000000000002';
select throws_ok($$select public.analytics_rule_save('r','{}',0)$$,'42501',null,'save needs the role');
select throws_ok($$select public.analytics_rule_publish('r',1)$$,'42501',null,'publish needs the role');
select throws_ok($$select public.analytics_rule_activate('r',1,1)$$,'42501',null,'activate needs the role');
select throws_ok($$select public.analytics_rules_switch(true)$$,'42501',null,'switch needs the role');
select throws_ok($$select public.analytics_rules_admin()$$,'42501',null,'drafts need the role');
select throws_ok($$insert into private.analytics_rules(id,draft) values('x','{}')$$,'42501',null,'no direct writes');

set local request.jwt.claim.sub='a4000000-0000-4000-8000-000000000001';
select is(public.analytics_rule_save('r','{"n":1}',0),1,'draft saved');
select public.analytics_rules_switch(true);
select is(public.analytics_rules_active(),'[]','a draft is invisible');
select is(public.analytics_rule_publish('r',1),1,'first version');
select is(public.analytics_rules_active(),'[{"n":1,"id":"r","version":1}]','published and active');
select throws_ok($$select public.analytics_rule_save('r','{"n":9}',1)$$,'PT409',null,'stale edit conflicts');
select public.analytics_rule_save('r','{"n":2}',2);
select is(public.analytics_rules_active()->0->'n','1','editing does not change what is live');
select throws_ok($$select public.analytics_rule_publish('r',2)$$,'PT409',null,'the reviewed draft changed');
select is(public.analytics_rule_publish('r',3),2,'second version');
select public.analytics_rule_activate('r',1,4);
select is(public.analytics_rules_active()->0->'version','1','rollback after publish');
select throws_ok($$select public.analytics_rule_activate('r',7,5)$$,'22023',null,'unknown version');
select public.analytics_rules_switch(false);
select is(public.analytics_rules_active(),'[]','global switch');
select public.analytics_rules_switch(true);
select public.analytics_rule_activate('r',null,5);
select is(public.analytics_rules_active(),'[]','rule off');
reset role;
select results_eq('select op,version from private.analytics_rule_audit where rule=''r'' order by id',
 $$select * from (values('save',null::int),('publish',1),('save',null),('publish',2),('activate',1),('activate',null)) v$$,'every change audited');
select is((select count(*)::int from private.analytics_rule_audit where author='a4000000-0000-4000-8000-000000000001' and at is not null),9,'with author and date');
set local role anon;
select throws_ok($$select public.analytics_rules_active()$$,'42501',null,'not for visitors');
select * from finish();
rollback;
