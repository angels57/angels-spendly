-- Informes para administradores. La membresía se concede solo desde el
-- servidor (SQL o service_role) y se comprueba en cada consulta.
create table private.analytics_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table private.analytics_admins enable row level security;
revoke all on private.analytics_admins from public,anon,authenticated;

create function public.analytics_is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from private.analytics_admins where user_id=auth.uid())
$$;

create function private.analytics_require_admin() returns void
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.analytics_is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
end $$;

create function private.analytics_filtered(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text)
returns setof private.analytics_events language sql stable security definer set search_path='' as $$
  select * from private.analytics_events
  where at>=p_from and at<p_to
    and (p_release is null or release=p_release)
    and (p_device is null or device=p_device)
    and (p_route is null or route=p_route)
$$;

-- Una fila por sesión. Cada paso del embudo exige los anteriores en orden,
-- así que una sesión aporta como máximo una conversión.
create function private.analytics_journeys(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text)
returns table(owner uuid,session_id uuid,release text,device text,started timestamptz,ended timestamptz,
  events bigint,clicks bigint,active_ms bigint,voice_failures bigint,save_failures bigint,
  opened int,voice int,heard int,voice_saved boolean,manual_after_voice boolean,saved boolean,pending boolean)
language sql stable security definer set search_path='' as $$
  -- Una pasada por paso: cada ventana usa el resultado de la anterior.
  with o as (
    select f.*,min(seq) filter(where kind='flow' and action='add_open') over w o_open,
      min(seq) filter(where action='save_pending') over w o_pending
    from private.analytics_filtered(p_from,p_to,p_release,p_device,p_route) f window w as (partition by owner,session_id)
  ),
  v as (select *,min(seq) filter(where action='voice_start' and seq>o_open) over(partition by owner,session_id) o_voice from o),
  h as (select *,min(seq) filter(where action='voice_success' and seq>o_voice) over(partition by owner,session_id) o_heard from v)
  select owner,session_id,max(release),max(device),min(at),max(at),count(*),
    count(*) filter(where kind='click'),
    coalesce(sum(active_ms),0)::bigint,
    count(*) filter(where action='voice_failed'),
    count(*) filter(where action='save_failed'),
    min(o_open),min(o_voice),min(o_heard),
    coalesce(bool_or(action='save_success' and seq>o_heard),false),
    coalesce(bool_or(action='manual_start' and seq>o_voice),false),
    coalesce(bool_or(action='save_success' and seq>o_open),false),
    -- Queda pendiente si se confirmaron menos guardados de los que esperaban.
    count(*) filter(where action='save_pending')>count(*) filter(where action='save_success' and seq>o_pending)
  from h group by owner,session_id
$$;

create function public.analytics_summary(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (
    with j as materialized (select * from private.analytics_journeys(p_from,p_to,p_release,p_device,p_route))
    select jsonb_build_object(
      'sessions',count(*),'events',coalesce(sum(events),0),'clicks',coalesce(sum(clicks),0),
      'activeMs',coalesce(sum(active_ms),0),'starts',count(opened),'voice',count(voice),'heard',count(heard),
      'voiceSaved',count(*) filter(where voice_saved),'voiceFailures',coalesce(sum(voice_failures),0),
      'voiceFailedSessions',count(*) filter(where voice is not null and voice_failures>0),
      'manualAfterVoice',count(*) filter(where manual_after_voice),'saved',count(*) filter(where saved),
      'pending',count(*) filter(where pending),'saveFailures',coalesce(sum(save_failures),0),
      'signals',(select coalesce(jsonb_agg(x order by x.total desc,x.code,x.target),'[]') from (
        select action code,target,count(*) total,count(distinct(owner,session_id)) sessions
        from private.analytics_filtered(p_from,p_to,p_release,p_device,p_route) where kind='signal' group by action,target) x),
      'releases',(select coalesce(jsonb_agg(x order by string_to_array(x.release,'.')::int[]),'[]') from (
        select release,count(*) sessions,count(opened) starts,count(voice) voice,count(*) filter(where voice_saved) "voiceSaved",
          count(*) filter(where manual_after_voice) "manualAfterVoice",count(*) filter(where saved) saved
        from j group by release) x))
    from j);
end $$;

create function public.analytics_sessions(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text,p_before timestamptz)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (select coalesce(jsonb_agg(x order by x."startedAt" desc),'[]') from (
    select session_id "sessionId",started "startedAt",ended "endedAt",release,device,clicks,active_ms "activeMs",
      voice_failures "voiceFailures",saved,pending
    from private.analytics_journeys(p_from,p_to,p_release,p_device,p_route)
    where p_before is null or started<p_before
    order by started desc limit 51) x);
end $$;

-- Con el orden propio de la sesión. Nunca devuelve la cuenta.
create function public.analytics_timeline(p_session uuid,p_after int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (select coalesce(jsonb_agg(x order by x.seq),'[]') from (
    select id,seq,at,route,kind,action,release,locale,device,active_ms "activeMs",target
    from private.analytics_events where session_id=p_session and seq>p_after order by seq limit 51) x);
end $$;
create index analytics_events_timeline on private.analytics_events(session_id,seq);

revoke all on function public.analytics_is_admin(),private.analytics_require_admin(),
  private.analytics_filtered(timestamptz,timestamptz,text,text,text),
  private.analytics_journeys(timestamptz,timestamptz,text,text,text),
  public.analytics_summary(timestamptz,timestamptz,text,text,text),
  public.analytics_sessions(timestamptz,timestamptz,text,text,text,timestamptz),
  public.analytics_timeline(uuid,int) from public,anon,authenticated;
grant execute on function public.analytics_is_admin(),
  public.analytics_summary(timestamptz,timestamptz,text,text,text),
  public.analytics_sessions(timestamptz,timestamptz,text,text,text,timestamptz),
  public.analytics_timeline(uuid,int) to authenticated;
notify pgrst,'reload schema';
