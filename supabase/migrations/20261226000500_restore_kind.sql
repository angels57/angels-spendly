-- Las dos escrituras comparten transacción y las políticas RLS del usuario.
create function public.restore_transaction(p_row jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  r public.transactions := jsonb_populate_record(null::public.transactions, p_row);
begin
  insert into public.transactions (id, list_id, category_id, amount, currency, note, source, occurred_on, recurring_id)
    values (r.id, r.list_id, r.category_id, r.amount, r.currency, r.note, r.source, r.occurred_on, r.recurring_id);
  update public.transactions set kind = r.kind where id = r.id and kind <> r.kind;
end;
$$;

create function public.restore_recurring(p_row jsonb, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare
  r public.recurring_transactions := jsonb_populate_record(null::public.recurring_transactions, p_row);
begin
  insert into public.recurring_transactions (id, list_id, category_id, amount, currency, note,
      frequency, start_date, end_date, first_day, second_day, generated_count, next_run)
    values (r.id, r.list_id, r.category_id, r.amount, r.currency, r.note,
      r.frequency, r.start_date, r.end_date, r.first_day, r.second_day, r.generated_count, r.next_run);
  update public.recurring_transactions set kind = r.kind where id = r.id and kind <> r.kind;
  update public.transactions set recurring_id = r.id
    where list_id = r.list_id and id = any(p_ids) and recurring_id is null;
end;
$$;

revoke execute on function public.restore_transaction(jsonb), public.restore_recurring(jsonb,uuid[]) from public, anon;
grant execute on function public.restore_transaction(jsonb), public.restore_recurring(jsonb,uuid[]) to authenticated;
