-- Keep the original cash date. The due date identifies the installment covered.
alter table public.transactions add column agenda_due date;

create function public.agenda_link(p_list uuid,p_rule uuid,p_due date,p_tx uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.recurring_transactions; t public.transactions;
begin
 if not public.is_list_member(p_list) then return false; end if;
 select * into r from public.recurring_transactions where id=p_rule and list_id=p_list and kind='expense' and next_run=p_due and (end_date is null or end_date>=p_due) for update;
 if not found then return false; end if;
 select * into t from public.transactions where id=p_tx and list_id=p_list and kind='expense' and recurring_id is null and agenda_due is null and amount=r.amount and currency=r.currency and occurred_on between p_due-31 and least(p_due,(now() at time zone 'America/Bogota')::date) for update;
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
