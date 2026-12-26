alter table public.pockets add column for_debt boolean not null default false;
notify pgrst,'reload schema';
