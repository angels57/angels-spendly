create table public.pay_plans (
 list_id uuid references public.lists(id) on delete cascade,
 currency text check (currency ~ '^[A-Z]{3}$'),
 first_day integer not null check (first_day between 1 and 27),
 second_day integer not null check (second_day between first_day+1 and 31),
 income bigint not null check (income between 1 and 999999999999),
 obligations bigint not null check (obligations >= 0),
 needs bigint not null check (needs >= 0),
 savings bigint not null check (savings >= 0),
 extra bigint not null check (extra >= 0),
 wants bigint not null check (wants >= 0),
 categories uuid[] not null check (cardinality(categories) between 1 and 200),
 check (income >= obligations + needs + savings + extra + wants),
 primary key (list_id,currency)
);
alter table public.pay_plans enable row level security;
revoke all on public.pay_plans from anon, public;
grant select,insert,update,delete on public.pay_plans to authenticated;
create policy read_plan on public.pay_plans for select to authenticated
 using (public.is_list_member(list_id));
create policy manage_plan on public.pay_plans for all to authenticated
 using (public.is_list_owner(list_id)) with check (public.is_list_owner(list_id));
notify pgrst, 'reload schema';
