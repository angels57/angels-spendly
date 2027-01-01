-- Reglas versionadas. Una versión publicada no cambia: revertir es activar
-- otra. El contenido se valida con el contrato de la app antes de guardarlo y
-- otra vez antes de entregarlo.
create table private.analytics_settings(
  one boolean primary key default true check(one),
  rules_on boolean not null default false
);
insert into private.analytics_settings default values;

create table private.analytics_rules(
  id text primary key check(id ~ '^[a-z][a-z0-9_]{0,39}$'),
  draft jsonb not null check(jsonb_typeof(draft)='object' and length(draft::text)<4000),
  -- Cambia con cada escritura: quien edita sobre algo antiguo recibe conflicto.
  revision int not null default 1,
  version int not null default 0,
  active int
);
create table private.analytics_rule_versions(
  rule text not null references private.analytics_rules(id) on delete cascade,
  version int not null,
  body jsonb not null,
  primary key(rule,version)
);
create table private.analytics_rule_audit(
  id bigint generated always as identity primary key,
  rule text,
  op text not null,
  version int,
  at timestamptz not null default now(),
  author uuid references auth.users(id) on delete set null
);
alter table private.analytics_settings enable row level security;
alter table private.analytics_rules enable row level security;
alter table private.analytics_rule_versions enable row level security;
alter table private.analytics_rule_audit enable row level security;
revoke all on private.analytics_settings,private.analytics_rules,private.analytics_rule_versions,private.analytics_rule_audit from public,anon,authenticated;

-- Bloquea la fila, así dos publicaciones simultáneas no se pisan.
create function private.analytics_rule_lock(p_id text,p_revision int) returns private.analytics_rules
language plpgsql security definer set search_path='' as $$
declare r private.analytics_rules;
begin
  perform private.analytics_require_admin();
  select * into r from private.analytics_rules where id=p_id for update;
  if r.id is null or r.revision<>p_revision then raise exception 'conflict' using errcode='PT409'; end if;
  return r;
end $$;

create function private.analytics_audit(p_rule text,p_op text,p_version int) returns void
language sql security definer set search_path='' as $$
  insert into private.analytics_rule_audit(rule,op,version,author) values(p_rule,p_op,p_version,auth.uid())
$$;

create function public.analytics_rule_save(p_id text,p_draft jsonb,p_revision int) returns int
language plpgsql security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  if p_revision=0 then
    insert into private.analytics_rules(id,draft) values(p_id,p_draft) on conflict do nothing;
    if not found then raise exception 'conflict' using errcode='PT409'; end if;
  else
    perform private.analytics_rule_lock(p_id,p_revision);
    update private.analytics_rules set draft=p_draft,revision=revision+1 where id=p_id;
  end if;
  perform private.analytics_audit(p_id,'save',null);
  return p_revision+1;
end $$;

create function public.analytics_rule_publish(p_id text,p_revision int) returns int
language plpgsql security definer set search_path='' as $$
declare r private.analytics_rules:=private.analytics_rule_lock(p_id,p_revision);
begin
  insert into private.analytics_rule_versions values(p_id,r.version+1,r.draft);
  update private.analytics_rules set version=r.version+1,active=r.version+1,revision=revision+1 where id=p_id;
  perform private.analytics_audit(p_id,'publish',r.version+1);
  return r.version+1;
end $$;

-- p_version null la apaga. Una anterior revierte.
create function public.analytics_rule_activate(p_id text,p_version int,p_revision int) returns int
language plpgsql security definer set search_path='' as $$
begin
  perform private.analytics_rule_lock(p_id,p_revision);
  if p_version is not null and not exists(select from private.analytics_rule_versions where rule=p_id and version=p_version) then
    raise exception 'unknown_version' using errcode='22023';
  end if;
  update private.analytics_rules set active=p_version,revision=revision+1 where id=p_id;
  perform private.analytics_audit(p_id,'activate',p_version);
  return p_revision+1;
end $$;

create function public.analytics_rules_switch(p_on boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  update private.analytics_settings set rules_on=p_on where one;
  perform private.analytics_audit(null,case when p_on then 'on' else 'off' end,null);
end $$;

create function public.analytics_rules_admin() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return jsonb_build_object(
    'on',(select rules_on from private.analytics_settings),
    'rules',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]') from private.analytics_rules r),
    'audit',(select coalesce(jsonb_agg(a order by a.n desc),'[]') from (
      select id n,rule,op,version,at,left(author::text,8) author,author is not distinct from auth.uid() mine
      from private.analytics_rule_audit order by id desc limit 30) a));
end $$;

create function public.analytics_rules_active() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(v.body||jsonb_build_object('id',r.id,'version',v.version) order by r.id),'[]')
  from private.analytics_rules r join private.analytics_rule_versions v on v.rule=r.id and v.version=r.active
  where (select rules_on from private.analytics_settings)
$$;

revoke all on function private.analytics_rule_lock(text,int),private.analytics_audit(text,text,int),
  public.analytics_rule_save(text,jsonb,int),public.analytics_rule_publish(text,int),
  public.analytics_rule_activate(text,int,int),public.analytics_rules_switch(boolean),
  public.analytics_rules_admin(),public.analytics_rules_active() from public,anon,authenticated;
grant execute on function public.analytics_rule_save(text,jsonb,int),public.analytics_rule_publish(text,int),
  public.analytics_rule_activate(text,int,int),public.analytics_rules_switch(boolean),
  public.analytics_rules_admin(),public.analytics_rules_active() to authenticated;
notify pgrst,'reload schema';
