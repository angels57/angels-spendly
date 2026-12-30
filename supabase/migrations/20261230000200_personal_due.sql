create function public.personal_due(p_list uuid,p_currency text,p_loan uuid,p_due date default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update private.personal_loans l set due=p_due
 where l.id=p_loan and l.owner_id=auth.uid() and l.list_id=p_list and l.currency=p_currency
 and public.is_list_member(p_list)
 and l.principal>(select coalesce(sum(p.cents),0) from private.personal_payments p where p.loan=l.id);
 return found;
end $$;
revoke all on function public.personal_due(uuid,text,uuid,date) from public,anon;
grant execute on function public.personal_due(uuid,text,uuid,date) to authenticated;
notify pgrst,'reload schema';
