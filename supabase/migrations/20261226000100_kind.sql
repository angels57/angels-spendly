alter table public.transactions add column kind public.category_kind;
alter table public.recurring_transactions add column kind public.category_kind;

update public.transactions t set kind = c.kind
from public.categories c where c.list_id = t.list_id and c.id = t.category_id;
update public.recurring_transactions r set kind = c.kind
from public.categories c where c.list_id = r.list_id and c.id = r.category_id;

-- Sin categoría no podemos reconstruir el signo histórico. Conservar el
-- comportamiento anterior e informar cuántas filas quedan para revisión.
do $$
declare
  movements bigint;
  rules bigint;
begin
  update public.transactions set kind = 'expense' where kind is null;
  get diagnostics movements = row_count;
  update public.recurring_transactions set kind = 'expense' where kind is null;
  get diagnostics rules = row_count;
  raise notice 'Sin categoría, clasificados como gasto: % movimientos y % reglas', movements, rules;
end;
$$;

alter table public.transactions alter column kind set default 'expense', alter column kind set not null;
alter table public.recurring_transactions alter column kind set default 'expense', alter column kind set not null;

create function public.derive_transaction_kind()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.category_id is not distinct from old.category_id then
      return new;
    end if;
    -- Borrar o deshacer una categoría no reclasifica las filas afectadas.
    if new.category_id is null or (
      old.category_id is null and
      new.category_id::text = current_setting('spendly.restore_category_id', true)
    ) then
      new.kind := old.kind;
      return new;
    end if;
  elsif tg_table_name = 'transactions' then
    -- La regla ya tiene su propio tipo aunque la categoría haya cambiado.
    if new.recurring_id is not null and new.source = 'recurring' then
      return new;
    end if;
  end if;

  if new.category_id is not null then
    select c.kind into new.kind from public.categories c
      where c.id = new.category_id and c.list_id = new.list_id;
  end if;
  return new;
end;
$$;

create trigger derive_transaction_kind before insert or update of category_id
  on public.transactions for each row execute function public.derive_transaction_kind();
create trigger derive_recurring_kind before insert or update of category_id
  on public.recurring_transactions for each row execute function public.derive_transaction_kind();

create or replace function public.generate_recurring(
  p_list_id uuid default null,
  p_until date default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_date date;
  v_count int;
  v_created int := 0;
begin
  if p_list_id is null then
    if (select auth.uid()) is not null then
      raise exception 'generate_recurring sin lista solo para tareas del sistema';
    end if;
  elsif not public.is_list_member(p_list_id) then
    raise exception 'no eres miembro de esta lista';
  end if;

  for r in
    select rt.*, coalesce(p_until, public.local_today(p.time_zone)) as until
    from public.recurring_transactions rt
    join public.lists l on l.id = rt.list_id
    left join public.profiles p on p.id = l.owner_id
    where rt.next_run <= coalesce(p_until, public.local_today(p.time_zone))
      and (rt.end_date is null or rt.next_run <= rt.end_date)
      and (p_list_id is null or rt.list_id = p_list_id)
    for update of rt skip locked
  loop
    v_date := r.next_run;
    v_count := r.generated_count;
    while v_date <= r.until and (r.end_date is null or v_date <= r.end_date) loop
      insert into public.transactions (
        list_id, category_id, created_by, amount, currency,
        occurred_on, note, source, recurring_id, kind
      )
      values (
        r.list_id, r.category_id, r.created_by, r.amount, r.currency,
        v_date, r.note, 'recurring', r.id, r.kind
      )
      on conflict (recurring_id, occurred_on) do nothing;

      v_count := v_count + 1;
      v_date := public.recurrence_date(
        r.start_date, r.frequency, v_count, r.first_day, r.second_day
      );
      v_created := v_created + 1;
    end loop;

    update public.recurring_transactions
    set generated_count = v_count, next_run = v_date
    where id = r.id;
  end loop;

  return v_created;
end;
$$;

revoke execute on function public.generate_recurring(uuid, date) from public, anon;
grant execute on function public.generate_recurring(uuid, date) to authenticated, service_role;
