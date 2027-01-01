-- Un informe con IA por filtros y día, con tope diario. Se reserva antes de
-- llamar al proveedor: dos clics simultáneos no pagan dos veces.
create table private.analytics_insights(
  day date not null default (now() at time zone 'America/Bogota')::date,
  key text not null check(length(key)<=400),
  insights jsonb,
  author uuid references auth.users(id) on delete set null,
  primary key(day,key)
);
alter table private.analytics_insights enable row level security;
revoke all on private.analytics_insights from public,anon,authenticated;

-- p_limit null: solo consultar.
create function public.analytics_insight_claim(p_key text,p_limit int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  today date:=(now() at time zone 'America/Bogota')::date;
  r private.analytics_insights;
begin
  perform private.analytics_require_admin();
  if p_limit is not null then lock table private.analytics_insights in share row exclusive mode; end if;
  select * into r from private.analytics_insights where day=today and key=p_key;
  if r.key is not null then return jsonb_build_object('status','used','insights',r.insights); end if;
  if p_limit is null then return '{"status":"none"}'; end if;
  if (select count(*) from private.analytics_insights where day=today)>=p_limit then return '{"status":"quota"}'; end if;
  delete from private.analytics_insights where day<today-30;
  insert into private.analytics_insights(day,key,author) values(today,p_key,auth.uid());
  return '{"status":"new"}';
end $$;

create function public.analytics_insight_store(p_key text,p_insights jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  update private.analytics_insights set insights=p_insights
  where day=(now() at time zone 'America/Bogota')::date and key=p_key;
end $$;

revoke all on function public.analytics_insight_claim(text,int),public.analytics_insight_store(text,jsonb) from public,anon,authenticated;
grant execute on function public.analytics_insight_claim(text,int),public.analytics_insight_store(text,jsonb) to authenticated;
notify pgrst,'reload schema';
