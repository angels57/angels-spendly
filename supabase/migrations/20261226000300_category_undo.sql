create table public.category_undo (
  token uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  list_id uuid not null references public.lists on delete cascade,
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes'),
  category jsonb not null,
  budgets jsonb not null,
  transaction_ids uuid[] not null,
  recurring_ids uuid[] not null
);
create index category_undo_expiry on public.category_undo (expires_at);

alter table public.category_undo enable row level security;
-- Solo las funciones pueden escribir instantáneas o consumirlas.
revoke all on public.category_undo from public, anon, authenticated;
grant select on public.category_undo to authenticated;
create policy read_own_undo on public.category_undo for select to authenticated
  using (user_id = (select auth.uid()) and public.is_list_member(list_id));

create function public.delete_category_with_undo(p_category_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_category public.categories;
  v_token uuid;
begin
  -- Evita que se creen vínculos nuevos durante la eliminación.
  select * into v_category from public.categories
    where id = p_category_id and public.is_list_member(list_id) for update;
  if not found then
    raise exception 'invalid category';
  end if;

  -- RETURNING captura exactamente los vínculos que se quitaron.
  with rules as (
    update public.recurring_transactions set category_id = null
      where list_id = v_category.list_id and category_id = p_category_id returning id
  ), movements as (
    update public.transactions set category_id = null
      where list_id = v_category.list_id and category_id = p_category_id returning id
  ), removed as (
    delete from public.budgets where list_id = v_category.list_id and category_id = p_category_id
      returning *
  )
  insert into public.category_undo (user_id, list_id, category, budgets, transaction_ids, recurring_ids)
    select auth.uid(), l.id, to_jsonb(v_category),
      -- Antes de la migración de divisas se usa la moneda de la lista.
      -- Después, la moneda guardada en cada presupuesto tiene prioridad.
      (select coalesce(jsonb_agg(jsonb_build_object('currency', l.currency) || to_jsonb(b)), '[]')
        from removed b),
      array(select id from movements), array(select id from rules)
    from public.lists l where l.id = v_category.list_id
    returning token into strict v_token;

  delete from public.categories where id = p_category_id;
  return v_token;
end;
$$;

create function public.restore_category(p_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  snapshot public.category_undo;
  v_id uuid;
  previous_setting text := current_setting('spendly.restore_category_id', true);
begin
  -- Si falla cualquier paso, la transacción devuelve también el token.
  delete from public.category_undo
    where token = p_token and user_id = auth.uid() and public.is_list_member(list_id)
      and expires_at > clock_timestamp()
    returning * into snapshot;
  if not found then
    raise exception 'invalid undo token';
  end if;

  insert into public.categories
    select * from jsonb_populate_record(null::public.categories, snapshot.category)
    returning id into v_id;
  insert into public.budgets
    select * from jsonb_populate_recordset(null::public.budgets, snapshot.budgets);

  perform set_config('spendly.restore_category_id', v_id::text, true);
  update public.recurring_transactions set category_id = v_id
    where list_id = snapshot.list_id and id = any(snapshot.recurring_ids) and category_id is null;
  update public.transactions set category_id = v_id
    where list_id = snapshot.list_id and id = any(snapshot.transaction_ids) and category_id is null;
  perform set_config('spendly.restore_category_id', previous_setting, true);
end;
$$;

revoke execute on function public.delete_category_with_undo(uuid), public.restore_category(uuid) from public, anon;
grant execute on function public.delete_category_with_undo(uuid), public.restore_category(uuid) to authenticated;

select cron.schedule('purge-category-undo', '*/5 * * * *',
  $$delete from public.category_undo where expires_at <= now()$$);
