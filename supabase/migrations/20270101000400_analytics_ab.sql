-- Experimentos A/B sobre una versión publicada de una regla. A conserva la
-- interfaz y B recibe la sugerencia. Uno a la vez por zona de la app.
create table private.analytics_experiments(
  id uuid primary key default gen_random_uuid(),
  rule text not null,
  rule_version int not null,
  surface text not null default 'quick_add',
  status text not null default 'running' check(status in('running','paused','closed')),
  reason text,
  -- Fijados antes de empezar.
  baseline numeric not null check(baseline>0 and baseline<1),
  min_effect numeric not null check(min_effect>0 and baseline+min_effect<1),
  sample int not null check(sample>0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  stats jsonb,
  author uuid references auth.users(id) on delete set null,
  foreign key(rule,rule_version) references private.analytics_rule_versions(rule,version) on delete cascade,
  check(ends_at-starts_at between interval '7 days' and interval '28 days')
);
create unique index analytics_experiments_one on private.analytics_experiments(surface) where status='running';
create table private.analytics_assignments(
  experiment uuid not null references private.analytics_experiments(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  variant text not null check(variant in('A','B')),
  primary key(experiment,owner)
);
-- Una exposición por cuenta: la segunda se confirma y se descarta.
create unique index analytics_events_exposure on private.analytics_events(owner,experiment) where kind='experiment';
alter table private.analytics_experiments enable row level security;
alter table private.analytics_assignments enable row level security;
revoke all on private.analytics_experiments,private.analytics_assignments from public,anon,authenticated;

-- Empezar y activar se excluyen también si ocurren a la vez.
create function private.analytics_surface_lock() returns void
language sql security definer set search_path='' as $$ select pg_advisory_xact_lock(hashtext('analytics:quick_add')) $$;

create function private.analytics_rule_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform private.analytics_surface_lock();
  if exists(select from private.analytics_experiments where status='running') then
    raise exception 'experiment_running' using errcode='PT409';
  end if;
  return new;
end $$;
create trigger analytics_rule_guard before update of active on private.analytics_rules
for each row when(new.active is not null and new.active is distinct from old.active) execute function private.analytics_rule_guard();

create function public.analytics_experiment_start(p_rule text,p_version int,p_baseline numeric,p_effect numeric,p_sample int,p_days int) returns uuid
language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
  perform private.analytics_require_admin();
  perform private.analytics_surface_lock();
  if exists(select from private.analytics_rules where active is not null)
    or exists(select from private.analytics_experiments where status='running') then
    raise exception 'conflict' using errcode='PT409';
  end if;
  insert into private.analytics_experiments(rule,rule_version,baseline,min_effect,sample,ends_at,author)
  values(p_rule,p_version,p_baseline,p_effect,p_sample,now()+make_interval(days=>p_days),auth.uid()) returning id into e;
  perform private.analytics_audit(p_rule,'experiment_start',p_version);
  return e;
end $$;

create function public.analytics_experiment_stop(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r private.analytics_experiments;
begin
  perform private.analytics_require_admin();
  update private.analytics_experiments set status='paused',reason='manual',ended_at=now()
  where id=p_id and status='running' returning * into r;
  if r.id is null then raise exception 'conflict' using errcode='PT409'; end if;
  perform private.analytics_audit(r.rule,'experiment_stop',r.rule_version);
end $$;

-- Sorteo 50/50 la primera vez. Después, la misma respuesta en cualquier
-- dispositivo mientras la cuenta mantenga el permiso.
create function public.analytics_experiment_assign(p_experiment uuid) returns text
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from private.analytics_experiments where id=p_experiment and status='running' and now()<ends_at)
    or not (select rules_on from private.analytics_settings)
    or not exists(select from private.analytics_preferences where owner=auth.uid() and enabled and personalization) then
    return null;
  end if;
  insert into private.analytics_assignments values(p_experiment,auth.uid(),case when random()<.5 then 'A' else 'B' end)
  on conflict do nothing;
  return (select variant from private.analytics_assignments where experiment=p_experiment and owner=auth.uid());
end $$;

create or replace function public.analytics_rules_active() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(body order by body->>'id'),'[]') from (
    select v.body||jsonb_build_object('id',v.rule,'version',v.version) body
    from private.analytics_rules r join private.analytics_rule_versions v on v.rule=r.id and v.version=r.active
    union all
    select v.body||jsonb_build_object('id',v.rule,'version',v.version,'experiment',e.id)
    from private.analytics_experiments e join private.analytics_rule_versions v on v.rule=e.rule and v.version=e.rule_version
    where e.status='running' and now()<e.ends_at
  ) x where (select rules_on from private.analytics_settings)
$$;

revoke all on function private.analytics_surface_lock(),private.analytics_rule_guard(),
  public.analytics_experiment_start(text,int,numeric,numeric,int,int),public.analytics_experiment_stop(uuid),
  public.analytics_experiment_assign(uuid) from public,anon,authenticated;
grant execute on function public.analytics_experiment_start(text,int,numeric,numeric,int,int),
  public.analytics_experiment_stop(uuid),public.analytics_experiment_assign(uuid) to authenticated;
notify pgrst,'reload schema';
