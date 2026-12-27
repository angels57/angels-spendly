create table public.pay_tasks (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 list_id uuid not null references public.lists(id) on delete cascade,
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 period_start date not null,
 task text not null check(task in ('income','obligations','needs','savings','extra','wants','buffer','records','limits','bank','principal','report','surplus')),
 checked_at timestamptz not null default now(),
 primary key(user_id,list_id,currency,period_start,task)
);
alter table public.pay_tasks enable row level security;
revoke all on public.pay_tasks from public,anon,authenticated;
grant select,insert,delete on public.pay_tasks to authenticated;
create policy own_tasks on public.pay_tasks for all to authenticated
 using (user_id=(select auth.uid()) and public.is_list_member(list_id))
 with check (user_id=(select auth.uid()) and public.is_list_member(list_id));
notify pgrst,'reload schema';
