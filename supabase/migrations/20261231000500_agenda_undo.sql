-- next_run is the first unpaid installment. Later ones may already be covered
-- when a payment in between was deleted, so skip them when moving forward.
create function public.agenda_advance(p_rule uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare r public.recurring_transactions;
begin
  select * into r from public.recurring_transactions where id=p_rule and kind='expense' for update;
  if not found then return; end if;
  while exists(select from public.transactions where recurring_id=r.id and coalesce(agenda_due,occurred_on)=r.next_run) loop
    r.generated_count:=r.generated_count+1;
    r.next_run:=public.recurrence_date(r.start_date,r.frequency,r.generated_count,r.first_day,r.second_day);
  end loop;
  update public.recurring_transactions set generated_count=r.generated_count,next_run=r.next_run
    where id=r.id and generated_count<>r.generated_count;
end $$;
revoke all on function public.agenda_advance(uuid) from public,anon;
grant execute on function public.agenda_advance(uuid) to authenticated;

-- Deleting a confirmed payment makes its installment pending again. Income is
-- excluded because generate_recurring would post it again.
create function private.agenda_reopen() returns trigger
language plpgsql security invoker set search_path='' as $$
declare r public.recurring_transactions; n int;
begin
  select * into r from public.recurring_transactions
    where id=old.recurring_id and list_id=old.list_id and kind='expense' for update;
  if not found or old.agenda_due>=r.next_run then return null; end if;
  for n in reverse r.generated_count-1..0 loop
    if public.recurrence_date(r.start_date,r.frequency,n,r.first_day,r.second_day)=old.agenda_due then
      update public.recurring_transactions set generated_count=n,next_run=old.agenda_due where id=r.id;
      exit;
    end if;
  end loop;
  return null;
end $$;
revoke all on function private.agenda_reopen() from public,anon,authenticated;
create trigger agenda_reopen after delete on public.transactions for each row
  when (old.recurring_id is not null and old.agenda_due is not null)
  execute function private.agenda_reopen();

create or replace function public.agenda_pay(p_list uuid,p_rule uuid,p_due date,p_paid date,p_cents bigint,p_currency text)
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
  perform public.agenda_advance(r.id);
  return true;
end $$;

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
 perform public.agenda_advance(r.id);
 return true;
end $$;

-- Undo keeps the installment the payment covered.
create or replace function public.restore_transaction(p_row jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare
  r public.transactions := jsonb_populate_record(null::public.transactions, p_row);
begin
  insert into public.transactions (id, list_id, category_id, amount, currency, note, source, occurred_on, recurring_id, agenda_due)
    values (r.id, r.list_id, r.category_id, r.amount, r.currency, r.note, r.source, r.occurred_on, r.recurring_id, r.agenda_due);
  update public.transactions set kind = r.kind where id = r.id and kind <> r.kind;
  if r.recurring_id is not null and r.agenda_due is not null then
    perform public.agenda_advance(r.recurring_id);
  end if;
end $$;

-- Overdue expenses accumulate until confirmed. Weekly is the shortest
-- frequency, so the days left bound the installments. One extra covers
-- semimonthly dates less than a week apart.
create or replace function public.home_dues(p_list uuid,p_currency text,p_payday date)
returns table(day date,label text,cents bigint) language sql stable security invoker set search_path='' as $$
 select d.due,coalesce(nullif(r.note,''),c.name,'—'),(r.amount*100)::bigint
 from public.recurring_transactions r
 left join public.categories c on c.id=r.category_id and c.list_id=r.list_id
 cross join lateral generate_series(0,(p_payday-r.next_run)/7+1) i
 cross join lateral (select case when i=0 then r.next_run else public.recurrence_date(r.start_date,r.frequency,r.generated_count+i,r.first_day,r.second_day) end as due) d
 where r.list_id=p_list and r.currency=p_currency and r.kind='expense'
 and r.next_run<=p_payday and (r.end_date is null or d.due<=r.end_date)
 and (d.due<p_payday or (d.due=p_payday and (r.credit_reminder or c.report_group='obligations' or exists(select from public.credit_plans cp where cp.rule_id=r.id))))
 and not exists(select from public.transactions t where t.recurring_id=r.id and coalesce(t.agenda_due,t.occurred_on)=d.due)
 order by d.due,r.id
$$;
notify pgrst,'reload schema';
