create table private.offline_receipts (
  user_id uuid references auth.users on delete cascade,
  id uuid,
  list_id uuid not null references public.lists on delete cascade,
  currency text not null,
  operation jsonb not null,
  primary key(user_id,id)
);
revoke all on private.offline_receipts from public,anon,authenticated;

-- Both routes share the same row lock, balance calculation and retry checks.
create function private.personal_entry(p_list uuid,p_currency text,p_id uuid,p_day date,p_cents bigint,
 p_person text,p_borrowed boolean,p_due date default null,p_loan uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare l private.personal_loans;
begin
 if p_loan is null then
   insert into private.personal_loans values(p_id,auth.uid(),p_list,p_currency,p_person,p_borrowed,p_cents,p_day,p_due)
   on conflict do nothing;
   if not exists(select from private.personal_loans where id=p_id and owner_id=auth.uid() and list_id=p_list and currency=p_currency
    and principal=p_cents and person=p_person and borrowed=p_borrowed and due is not distinct from p_due and opened=p_day)
    then raise exception 'Invalid retry'; end if;
 else
   select * into strict l from private.personal_loans where id=p_loan and owner_id=auth.uid() and list_id=p_list
    and currency=p_currency and person=p_person and borrowed=p_borrowed and opened<=p_day for update;
   if exists(select from private.personal_payments where id=p_id and loan=l.id and cents=p_cents and paid=p_day) then return; end if;
   if p_cents>l.principal-(select coalesce(sum(cents),0) from private.personal_payments where loan=l.id)
    then raise exception 'Overpayment'; end if;
   insert into private.personal_payments values(p_id,l.id,p_day,p_cents);
 end if;
end $$;
revoke all on function private.personal_entry(uuid,text,uuid,date,bigint,text,boolean,date,uuid) from public,anon,authenticated;

create or replace function public.personal_entry(p_list uuid,p_currency text,p_id uuid,p_day date,p_cents bigint,
 p_person text,p_borrowed boolean,p_due date default null,p_loan uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select from public.lists where id=p_list and currency=p_currency and public.is_list_member(id))
 or p_day is null or p_day not between current_date-1 and current_date+1 then raise exception 'Invalid scope'; end if;
 perform private.personal_entry(p_list,p_currency,p_id,p_day,p_cents,p_person,p_borrowed,p_due,p_loan);
end $$;

create function public.offline_accept(p_op jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  scope jsonb := p_op->'scope';
  entry jsonb := p_op->'input';
  op_id uuid;
  active uuid;
  code text;
  captured date;
  category uuid;
  cents numeric;
  loan uuid;
  due date;
begin
  op_id := (p_op->>'id')::uuid;
  captured := (p_op->>'day')::date;
  select l.id,l.currency into active,code from public.lists l
    join public.list_members m on m.list_id=l.id
    where m.user_id=uid order by l.created_at limit 1 for share of l,m;
  if uid is null or active is null or (scope->>'userId')::uuid is distinct from uid
     or active is distinct from (scope->>'listId')::uuid or code is distinct from scope->>'currency'
     or (p_op->>'type'='tx' and code is distinct from entry->>'currency')
  then return 'forbidden'; end if;
  if op_id is null or captured is null or captured>current_date+1
    or (p_op->>'day') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or jsonb_typeof(p_op->'createdAt') is distinct from 'number'
  then return 'invalid'; end if;

  -- A concurrent retry waits for the writer. Exceptions undo this claim too.
  insert into private.offline_receipts values(uid,op_id,active,code,p_op) on conflict do nothing;
  if not found then
    if exists(select from private.offline_receipts where user_id=uid and id=op_id and operation=p_op)
    then return 'duplicate'; end if;
    return 'conflict';
  end if;

  if p_op->>'type'='loan' then
    loan := (entry->>'loan')::uuid;
    due := (entry->>'due')::date;
    if not coalesce((entry->'cents')::text ~ '^[1-9][0-9]{0,11}$'
      and jsonb_typeof(entry->'person')='string' and jsonb_typeof(entry->'borrowed')='boolean',false)
      or due<captured or (due is not null and (loan is not null or entry->>'due' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
      or loan=op_id or (p_op ? 'dependsOn' and (p_op->>'dependsOn')::uuid is distinct from loan)
    then raise check_violation; end if;
    perform private.personal_entry(active,code,op_id,captured,(entry->>'cents')::bigint,
      entry->>'person',(entry->>'borrowed')::boolean,due,loan);
  elsif p_op->>'type'='tx' then
    if not coalesce((entry->'amountCents')::text ~ '^[1-9][0-9]{0,9}$'
      and entry->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and entry->>'kind' in ('expense','income') and entry ? 'categoryId'
      and jsonb_typeof(entry->'note')='string' and length(entry->>'note')<=200
      and p_op->>'source' in ('text','manual','voice'),false)
    then raise check_violation; end if;
    cents := (entry->>'amountCents')::numeric;
    category := (entry->>'categoryId')::uuid;
    if category is not null then
      perform from public.categories where id=category and list_id=active and kind::text=entry->>'kind' for share;
      if not found then raise no_data_found; end if;
    end if;
    insert into public.transactions(id,created_by,list_id,category_id,kind,amount,currency,occurred_on,note,source)
      values(op_id,uid,active,category,(entry->>'kind')::public.category_kind,cents/100,code,
        (entry->>'date')::date,entry->>'note',(p_op->>'source')::public.transaction_source)
      on conflict(id) do nothing;
    if not found then
      -- sameTransaction, inside the receipt transaction for pre-existing online UUIDs.
      if exists(select from public.transactions t where t.id=op_id and t.created_by=uid and t.list_id=active
        and t.category_id is not distinct from category and t.kind::text=entry->>'kind'
        and t.amount=cents/100 and t.currency=code and t.occurred_on=(entry->>'date')::date
        and t.note=entry->>'note' and t.source::text=p_op->>'source' and t.recurring_id is null)
      then return 'duplicate'; end if;
      raise unique_violation;
    end if;
  else raise check_violation;
  end if;
  return 'accepted';
exception
  when data_exception or check_violation or not_null_violation then return 'invalid';
  when no_data_found or unique_violation or foreign_key_violation then return 'conflict';
  when raise_exception then
    if sqlerrm in ('Invalid retry','Overpayment') then return 'conflict'; end if;
    raise;
end $$;
revoke all on function public.offline_accept(jsonb) from public,anon;
grant execute on function public.offline_accept(jsonb) to authenticated;
notify pgrst,'reload schema';
