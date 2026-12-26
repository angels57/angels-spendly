create table public.pockets (
  id uuid primary key,
  list_id uuid not null references public.lists on delete cascade,
  currency text not null check(currency ~ '^[A-Z]{3}$'),
  name text not null check(length(trim(name)) between 1 and 60),
  target bigint check(target between 1 and 999999999999),
  opening bigint not null check(opening between 0 and 999999999999),
  created_at timestamptz not null default now()
);
create index pockets_list on public.pockets(list_id,currency);
create table public.pocket_entries (
  id uuid primary key,
  pocket_id uuid not null references public.pockets on delete cascade,
  amount bigint not null check(amount <> 0 and amount between -999999999999 and 999999999999),
  occurred_on date not null,
  created_at timestamptz not null default now()
);
create index pocket_history on public.pocket_entries(pocket_id, created_at desc);
alter table public.pockets enable row level security;
alter table public.pocket_entries enable row level security;
revoke all on public.pockets,public.pocket_entries from public,anon,authenticated;
grant select on public.pockets,public.pocket_entries to authenticated;
grant insert(id,list_id,currency,name,target,opening),update(name,target) on public.pockets to authenticated;
create policy read_pockets on public.pockets for select to authenticated
 using (public.is_list_member(list_id));
create policy own_pockets on public.pockets for all to authenticated
 using (public.is_list_owner(list_id)) with check (public.is_list_owner(list_id));
create policy read_entries on public.pocket_entries for select to authenticated
 using (exists(select 1 from public.pockets p where p.id=pocket_id));

-- Una sola operación por reintento. El bloqueo serializa retiros simultáneos.
create function public.move_pocket(p_list uuid,p_currency text,p_id uuid,p_request uuid,p_amount bigint,p_day date)
returns boolean language plpgsql security definer set search_path='' as $$
declare initial bigint;
begin
  if public.is_list_owner(p_list) is not true then return false; end if;
  select opening into initial from public.pockets
    where id=p_id and list_id=p_list and currency=p_currency for update;
  if not found then return false; end if;
  if exists(select from public.pocket_entries where id=p_request) then
    return exists(select from public.pocket_entries where id=p_request and pocket_id=p_id and amount=p_amount);
  end if;
  if initial + coalesce((select sum(amount) from public.pocket_entries where pocket_id=p_id),0)
     + p_amount not between 0 and 999999999999 then return false; end if;
  insert into public.pocket_entries(id,pocket_id,amount,occurred_on) values(p_request,p_id,p_amount,p_day);
  return true;
end $$;

create function public.pocket_summary(p_list uuid,p_currency text,p_from date,p_to date)
returns table(id uuid,name text,target bigint,opening bigint,balance bigint,net bigint,history jsonb)
language sql stable security invoker set search_path='' as $$
 select p.id,p.name,p.target,p.opening,
   (p.opening+coalesce(sum(e.amount),0))::bigint,
   coalesce(sum(e.amount) filter(where e.occurred_on>=p_from and e.occurred_on<p_to),0)::bigint,
   (select coalesce(jsonb_agg(h order by h.created_at desc),'[]'::jsonb)
    from (select m.id,m.amount,m.occurred_on,m.created_at from public.pocket_entries m
          where m.pocket_id=p.id order by m.created_at desc limit 10) h)
 from public.pockets p left join public.pocket_entries e on e.pocket_id=p.id
 where p.list_id=p_list and p.currency=p_currency
 group by p.id order by p.created_at,p.id;
$$;
revoke execute on function public.move_pocket(uuid,text,uuid,uuid,bigint,date),public.pocket_summary(uuid,text,date,date) from public,anon;
grant execute on function public.move_pocket(uuid,text,uuid,uuid,bigint,date),public.pocket_summary(uuid,text,date,date) to authenticated;
notify pgrst,'reload schema';
