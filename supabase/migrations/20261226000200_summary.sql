create function public.transaction_summary(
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
    and (p_q is null or strpos(lower(t.note), lower(p_q)) > 0)
    and (p_category is null
      or (p_category = 'none' and t.category_id is null)
      or t.category_id = nullif(p_category, 'none')::uuid)
  group by t.currency, t.kind, t.category_id
  order by 1, 2, 3;
$$;

revoke execute on function public.transaction_summary(uuid,date,date,text,text) from public, anon;
grant execute on function public.transaction_summary(uuid,date,date,text,text) to authenticated;
