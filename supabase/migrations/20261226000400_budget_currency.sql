-- Los presupuestos anteriores se mostraban en la moneda principal de la lista.
alter table public.budgets add column currency char(3);
update public.budgets b set currency = l.currency
  from public.lists l where l.id = b.list_id;

alter table public.budgets
  alter column currency set not null,
  add constraint budgets_currency_iso check (currency ~ '^[A-Z]{3}$'),
  drop constraint budgets_list_id_category_id_key,
  add unique (list_id, category_id, currency);

-- delete_category_with_undo conserva la moneda de cada fila en JSON y
-- restore_category usa el tipo actualizado de public.budgets al restaurar.
