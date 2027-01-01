-- Recorridos y mapa de calor para el panel.

-- shortcut: las 500 sesiones más recientes, agregar en SQL si se quedan cortas.
create function public.analytics_paths(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (select coalesce(jsonb_agg(s.steps),'[]') from (
    select jsonb_agg(jsonb_build_object('seq',seq,'at',at,'route',route,'kind',kind,'action',action) order by seq) steps
    from private.analytics_filtered(p_from,p_to,p_release,p_device,p_route) where kind in('page_view','flow')
    group by owner,session_id order by max(at) desc limit 500) s);
end $$;

-- Una celda con menos de 10 sesiones podría señalar a una persona.
create function public.analytics_heatmap(p_from timestamptz,p_to timestamptz,p_release text,p_device text,p_route text,p_surface text,p_layout text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.analytics_require_admin();
  return (select jsonb_build_object(
    'cells',coalesce(jsonb_agg(jsonb_build_object('x',x,'y',y,'clicks',clicks)) filter(where sessions>=10),'[]'),
    'hidden',coalesce(sum(clicks) filter(where sessions<10),0))
  from (
    select cell_x x,cell_y y,count(*) clicks,count(distinct(owner,session_id)) sessions
    from private.analytics_filtered(p_from,p_to,p_release,p_device,p_route)
    where kind='click' and cell_x is not null and cell_y is not null and surface=p_surface and layout=p_layout
    group by 1,2) c);
end $$;

revoke all on function public.analytics_paths(timestamptz,timestamptz,text,text,text),
  public.analytics_heatmap(timestamptz,timestamptz,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.analytics_paths(timestamptz,timestamptz,text,text,text),
  public.analytics_heatmap(timestamptz,timestamptz,text,text,text,text,text) to authenticated;
notify pgrst,'reload schema';
