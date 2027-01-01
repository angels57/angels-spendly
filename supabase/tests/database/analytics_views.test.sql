begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into auth.users(id,email) values('a3000000-0000-4000-8000-000000000001','analytics-views@example.test');
delete from private.analytics_events;
insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device,cell_x,cell_y,surface,layout)
select 'a3000000-0000-4000-8000-000000000001',gen_random_uuid(),md5(s::text)::uuid,gen_random_uuid(),c,'2027-03-05 12:00+00','/','click','other','1.9.0','es','mobile',
 x,5,'content','narrow'
from (select s,0 x,0 c from generate_series(1,10) s union all select s,1,1 from generate_series(1,9) s union all select 1,1,c from generate_series(2,20) c) v;
set local role authenticated;
set local request.jwt.claim.sub='a3000000-0000-4000-8000-000000000001';
select throws_ok($$select public.analytics_heatmap('2027-03-05','2027-03-06',null,null,null,'content','narrow')$$,'42501',null,'heatmap needs the role');
select throws_ok($$select public.analytics_paths('2027-03-05','2027-03-06',null,null,null)$$,'42501',null,'paths need the role');
reset role;
insert into private.analytics_admins values('a3000000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.analytics_heatmap('2027-03-05','2027-03-06',null,null,null,'content','narrow'),
 '{"cells":[{"x":0,"y":5,"clicks":10}],"hidden":28}','nine sessions stay hidden, however many clicks');
select is(public.analytics_heatmap('2027-03-05','2027-03-06','2.0.0',null,null,'content','narrow'),'{"cells":[],"hidden":0}','other version');
select is(public.analytics_heatmap('2027-03-05','2027-03-06',null,null,null,'content','wide')->'cells','[]','other layout');
select is(public.analytics_paths('2027-03-05','2027-03-06',null,null,null),'[]','clicks are not path steps');
select * from finish();
rollback;
