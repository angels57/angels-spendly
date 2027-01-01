-- Undo or remove a personal loan, or one of its payments, from its own owner only.
create function public.personal_delete(p_list uuid,p_currency text,p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_list_member(p_list) then return false; end if;
 delete from private.personal_payments p using private.personal_loans l
 where p.id=p_id and l.id=p.loan and l.owner_id=auth.uid() and l.list_id=p_list and l.currency=p_currency;
 if found then return true; end if;
 delete from private.personal_loans
 where id=p_id and owner_id=auth.uid() and list_id=p_list and currency=p_currency;
 return found;
end $$;
revoke all on function public.personal_delete(uuid,text,uuid) from public,anon;
grant execute on function public.personal_delete(uuid,text,uuid) to authenticated;

-- Same reader, now with each payment's id so it can be removed.
create or replace function public.personal_snapshot(p_list uuid,p_currency text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(l)-'owner_id'-'list_id'-'currency' ||
 jsonb_build_object('payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'paid',p.paid,'cents',p.cents) order by paid)
 from private.personal_payments p where p.loan=l.id),'[]'::jsonb)) order by due,opened desc),'[]'::jsonb)
 from private.personal_loans l where owner_id=auth.uid() and list_id=p_list and currency=p_currency and public.is_list_member(p_list)
$$;

-- «cafe» also finds «Café», in the totals as in the list.
create or replace function public.transaction_summary(
  p_list uuid,
  p_from date default null,
  p_to date default null,
  p_q text default null,
  p_category text default null
) returns table (
  currency text,
  kind public.category_kind,
  category_id uuid,
  total_cents bigint,
  transaction_count bigint
)
language sql stable security invoker set search_path = ''
as $$
  select t.currency::text, t.kind, t.category_id, (sum(t.amount) * 100)::bigint, count(*)
  from public.transactions as t
  where t.list_id = p_list
    and (p_from is null or t.occurred_on >= p_from)
    and (p_to is null or t.occurred_on < p_to)
    and (p_q is null or strpos(
      translate(lower(t.note), 'áéíóúüñ', 'aeiouun'),
      translate(lower(p_q), 'áéíóúüñ', 'aeiouun')) > 0)
    and (p_category is null
      or (p_category = 'none' and t.category_id is null)
      or t.category_id = nullif(p_category, 'none')::uuid)
  group by t.currency, t.kind, t.category_id
  order by 1, 2, 3;
$$;
notify pgrst,'reload schema';
