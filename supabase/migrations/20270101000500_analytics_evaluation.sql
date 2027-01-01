-- Revisión horaria. Pausa si B perjudica y cierra una sola vez, cuando ya
-- pudieron llegar las entregas sin conexión de la última ventana.

-- Por cuenta: la primera exposición y lo que pasó en los 10 minutos siguientes.
create function private.analytics_trial_stats(p_experiment uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'a',jsonb_build_object('exposed',count(*) filter(where variant='A'),'saved',count(*) filter(where variant='A' and saved),'errors',count(*) filter(where variant='A' and failed)),
    'b',jsonb_build_object('exposed',count(*) filter(where variant='B'),'saved',count(*) filter(where variant='B' and saved),'errors',count(*) filter(where variant='B' and failed)))
  from (
    select a.variant,
      exists(select from private.analytics_events s where s.owner=x.owner and s.action='save_success'
        and s.at>=x.at and s.at<=x.at+interval '10 minutes') saved,
      exists(select from private.analytics_events s where s.owner=x.owner and (s.action='save_failed' or s.action like 'error\_%')
        and s.at>=x.at and s.at<=x.at+interval '10 minutes') failed
    from private.analytics_events x
    join private.analytics_experiments e on e.id=x.experiment
    -- El grupo es el sorteado, no el que diga el dispositivo.
    join private.analytics_assignments a on a.experiment=x.experiment and a.owner=x.owner
    where x.kind='experiment' and x.experiment=p_experiment and x.at>=e.starts_at and x.at<e.ends_at
  ) t
$$;

create function private.analytics_review(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path='' as $$
declare e private.analytics_experiments; s jsonb; a numeric; b numeric;
begin
  for e in select * from private.analytics_experiments where status='running' for update skip locked loop
    s:=private.analytics_trial_stats(e.id);
    a:=(s->'a'->>'exposed')::numeric; b:=(s->'b'->>'exposed')::numeric;
    if a>=100 and b>=100 and (s->'b'->>'errors')::numeric/b-(s->'a'->>'errors')::numeric/a>=.02 then
      update private.analytics_experiments set status='paused',reason='errors',ended_at=p_now,stats=s where id=e.id;
    elsif p_now>=e.ends_at+interval '24 hours 10 minutes' then
      update private.analytics_experiments set status='closed',reason='ended',ended_at=p_now,stats=s where id=e.id;
    end if;
  end loop;
end $$;

create function public.analytics_experiments_admin() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (select coalesce(jsonb_agg(x order by x."startsAt" desc),'[]') from (
    select id,rule,rule_version "version",status,reason,baseline,min_effect "minEffect",sample,starts_at "startsAt",ends_at "endsAt",
      case when status='running' then jsonb_build_object(
        'a',jsonb_build_object('exposed',live->'a'->'exposed'),'b',jsonb_build_object('exposed',live->'b'->'exposed')) else stats end stats
    from private.analytics_experiments e
    left join lateral (select private.analytics_trial_stats(e.id) live where e.status='running') l on true
    order by starts_at desc limit 20) x);
end $$;

revoke all on function private.analytics_trial_stats(uuid),private.analytics_review(timestamptz),
  public.analytics_experiments_admin() from public,anon,authenticated;
grant execute on function public.analytics_experiments_admin() to authenticated;
select cron.schedule('analytics-review','20 * * * *','select private.analytics_review()');
notify pgrst,'reload schema';
