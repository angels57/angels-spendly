-- Analítica de uso con consentimiento. Solo códigos y tiempos: ninguna tabla
-- admite texto libre, importes ni identificadores de movimientos.

create table private.analytics_preferences (
  owner uuid not null references auth.users(id) on delete cascade,
  device uuid not null,
  enabled boolean not null default false,
  personalization boolean not null default false,
  -- Cambia al encender o apagar: lo capturado antes de revocar ya no se acepta.
  version int not null default 1,
  updated_at timestamptz not null default now(),
  primary key(owner,device)
);

create table private.analytics_events (
  owner uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  session_id uuid not null,
  view_id uuid not null,
  seq int not null check(seq>=0),
  at timestamptz not null,
  received_at timestamptz not null default now(),
  route text not null check(route ~ '^/[a-z/]{0,30}$'),
  kind text not null check(kind in('click','flow','page_view','active_time','signal','suggestion','experiment')),
  action text not null check(action ~ '^[a-z_]{1,32}$'),
  release text not null check(release ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$'),
  locale text not null check(locale in('es','en')),
  device text not null check(device in('mobile','tablet','desktop')),
  -- Extensiones tipadas, cada una de un solo tipo de evento.
  active_ms int check(active_ms between 0 and 86400000),
  target text check(target ~ '^[a-z_]{1,32}$'),
  cell_x smallint check(cell_x between 0 and 19),
  cell_y smallint check(cell_y between 0 and 39),
  surface text check(surface in('content','nav','dock','dialog')),
  layout text check(layout in('narrow','wide')),
  rule text check(rule ~ '^[a-z][a-z0-9_]{0,39}$'),
  rule_version int check(rule_version>0),
  experiment uuid,
  variant text check(variant in('A','B')),
  primary key(owner,id)
);
create index analytics_events_session on private.analytics_events(owner,session_id,seq);
create index analytics_events_at on private.analytics_events(at);
create index analytics_events_received on private.analytics_events(received_at);

-- "sessions" cuenta sesiones de ese día: no se puede sumar entre días para
-- obtener las de un período.
create table private.analytics_daily (
  day date not null,
  route text not null,
  kind text not null,
  action text not null,
  release text not null,
  device text not null,
  events bigint not null,
  sessions bigint not null,
  primary key(day,route,kind,action,release,device)
);

alter table private.analytics_preferences enable row level security;
alter table private.analytics_events enable row level security;
alter table private.analytics_daily enable row level security;
revoke all on private.analytics_preferences,private.analytics_events,private.analytics_daily from public,anon,authenticated;

create function public.analytics_get_preference(p_device uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enabled',enabled,'personalization',personalization,'version',version)
  from private.analytics_preferences where owner=auth.uid() and device=p_device
$$;

create function public.analytics_set_preference(p_device uuid,p_enabled boolean,p_personalization boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode='42501'; end if;
  insert into private.analytics_preferences as p(owner,device,enabled,personalization)
  values(auth.uid(),p_device,p_enabled,p_enabled and p_personalization)
  on conflict(owner,device) do update
    set enabled=excluded.enabled,personalization=excluded.personalization,version=p.version+(p.enabled<>excluded.enabled)::int,updated_at=now();
  return public.analytics_get_preference(p_device);
end $$;

create function public.analytics_ingest(p_device uuid,p_version int,p_events jsonb) returns uuid[]
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from private.analytics_preferences
    where owner=auth.uid() and device=p_device and version=p_version and enabled) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events) not between 1 and 20 then
    raise exception 'invalid_batch' using errcode='22023';
  end if;
  insert into private.analytics_events(owner,id,session_id,view_id,seq,at,route,kind,action,release,locale,device,
    active_ms,target,cell_x,cell_y,surface,layout,rule,rule_version,experiment,variant)
  select auth.uid(),e.id,e."sessionId",e."viewId",e.seq,e.at,e.route,e.kind,e.action,e.release,e.locale,e.device,
    e."activeMs",e.target,e."cellX",e."cellY",e.surface,e.layout,e.rule,e."ruleVersion",e.experiment,e.variant
  from jsonb_to_recordset(p_events) e(id uuid,"sessionId" uuid,"viewId" uuid,seq int,at timestamptz,route text,
    kind text,action text,release text,locale text,device text,"activeMs" int,target text,"cellX" smallint,
    "cellY" smallint,surface text,layout text,rule text,"ruleVersion" int,experiment uuid,variant text)
  -- La cola guarda 24 h. Fuera de ese margen el reloj del dispositivo no es
  -- fiable: se confirma para que no reintente, pero no se guarda.
  where e.at between now()-interval '25 hours' and now()+interval '10 minutes'
  on conflict(owner,id) do nothing;
  return array(select (e->>'id')::uuid from jsonb_array_elements(p_events) e);
end $$;

create function private.analytics_maintain(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path='' as $$
declare today date:=(p_now at time zone 'America/Bogota')::date;
begin
  -- Repite los últimos días completos: un evento puede llegar 24 h tarde.
  delete from private.analytics_daily where day between today-3 and today-1;
  insert into private.analytics_daily
  select (at at time zone 'America/Bogota')::date,route,kind,action,release,device,
    count(*),count(distinct(owner,session_id))
  from private.analytics_events
  where at>=((today-3)::timestamp at time zone 'America/Bogota')
    and at<(today::timestamp at time zone 'America/Bogota')
  group by 1,2,3,4,5,6;
  delete from private.analytics_events where received_at<p_now-interval '30 days';
  delete from private.analytics_daily where day<(today-interval '12 months')::date;
end $$;

revoke all on function public.analytics_get_preference(uuid),public.analytics_set_preference(uuid,boolean,boolean),
  public.analytics_ingest(uuid,int,jsonb),private.analytics_maintain(timestamptz) from public,anon,authenticated;
grant execute on function public.analytics_get_preference(uuid),public.analytics_set_preference(uuid,boolean,boolean),
  public.analytics_ingest(uuid,int,jsonb) to authenticated;

-- 02:10 en Bogotá.
select cron.schedule('analytics-maintain','10 7 * * *','select private.analytics_maintain()');
notify pgrst,'reload schema';
