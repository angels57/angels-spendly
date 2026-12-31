-- Each installment has its own due date, even when several are paid together.
alter table public.transactions drop constraint transactions_recurring_once;
create unique index transactions_recurring_once on public.transactions
  (recurring_id, coalesce(agenda_due, occurred_on)) where recurring_id is not null;

-- Preserve existing transactions and the automatic income schedule.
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
    where rt.kind = 'income' and rt.next_run <= coalesce(p_until, public.local_today(p.time_zone))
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
      on conflict (recurring_id, (coalesce(agenda_due, occurred_on))) where recurring_id is not null do nothing;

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

create function public.agenda_pay(p_list uuid,p_rule uuid,p_due date,p_paid date,p_cents bigint,p_currency text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  r public.recurring_transactions;
  today date;
begin
  if not public.is_list_member(p_list) then return false; end if;
  select public.local_today(time_zone) into today from public.profiles where id=auth.uid();
  if p_paid is null or today is null or p_paid > today
     or p_cents is null or p_cents not between 1 and 9999999999 then return false; end if;

  -- Serialize against linking another movement or double submission.
  select * into r from public.recurring_transactions
    where list_id=p_list and id=p_rule and kind='expense' and currency=p_currency
      and next_run=p_due and (end_date is null or end_date>=p_due) for update;
  if not found then return false; end if;

  insert into public.transactions
    (list_id,category_id,created_by,amount,currency,occurred_on,note,source,recurring_id,agenda_due,kind)
    values (p_list,r.category_id,auth.uid(),p_cents/100.0,r.currency,p_paid,r.note,'manual',r.id,p_due,'expense');
  update public.recurring_transactions
    set generated_count=r.generated_count+1,
        next_run=public.recurrence_date(r.start_date,r.frequency,r.generated_count+1,r.first_day,r.second_day)
    where id=r.id;
  if not found then raise exception 'Agenda update failed'; end if;
  return true;
end $$;
revoke all on function public.agenda_pay(uuid,uuid,date,date,bigint,text) from public,anon;
grant execute on function public.agenda_pay(uuid,uuid,date,date,bigint,text) to authenticated;

create or replace function public.agenda_link(p_list uuid,p_rule uuid,p_due date,p_tx uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.recurring_transactions; t public.transactions;
begin
 if not public.is_list_member(p_list) then return false; end if;
 select * into r from public.recurring_transactions where id=p_rule and list_id=p_list and kind='expense' and next_run=p_due and (end_date is null or end_date>=p_due) for update;
 if not found then return false; end if;
 select * into t from public.transactions where id=p_tx and list_id=p_list and kind='expense' and recurring_id is null and agenda_due is null and amount=r.amount and currency=r.currency and occurred_on between p_due-31 and (select public.local_today(time_zone) from public.profiles where id=auth.uid()) for update;
 if not found then return false; end if;
 if exists(select from public.credit_allocations a where a.transaction_id=t.id and not exists(select from public.credit_plans c where c.list_id=p_list and c.rule_id=r.id and c.currency=t.currency and c.name=a.credit)) then return false; end if;
 update public.transactions set recurring_id=r.id,agenda_due=p_due where id=t.id;
 if not found then return false; end if;
 update public.recurring_transactions set generated_count=r.generated_count+1,next_run=public.recurrence_date(r.start_date,r.frequency,r.generated_count+1,r.first_day,r.second_day) where id=r.id;
 if not found then raise exception 'Agenda update failed'; end if;
 return true;
end $$;
revoke all on function public.agenda_link(uuid,uuid,date,uuid) from public,anon;
grant execute on function public.agenda_link(uuid,uuid,date,uuid) to authenticated;
notify pgrst,'reload schema';
