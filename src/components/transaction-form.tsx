"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/amount-input";
import { FormFooter } from "@/components/form-footer";
import { CurrencySelect } from "@/components/currency-select";
import type { Category } from "@/lib/data";
import { formatAmountInput, type CurrencyCode } from "@/lib/money";
import { parseAmount, toISODate } from "@/lib/parser";
import { SAVED_FEEDBACK_MS, pause } from "@/lib/motion";
import type { TransactionInput } from "@/lib/schemas";
import { useT, useLocale } from "@/i18n/provider";
import type { ErrorCode } from "@/i18n/errors";

type Result = { ok: true } | { ok: false; error: ErrorCode };

export const selectClassName =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

export function KindSelect({
  value,
  onChange,
}: {
  value: TransactionInput["kind"];
  onChange: (kind: TransactionInput["kind"]) => void;
}) {
  const t = useT();
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{t.categories.type}</span>
      <select
        value={value}
        onChange={(event) =>
          onChange(event.target.value as TransactionInput["kind"])
        }
        className={selectClassName}
      >
        <option value="expense">{t.categories.expense}</option>
        <option value="income">{t.categories.income}</option>
      </select>
    </label>
  );
}

export function TransactionForm({
  fixedCurrency = false,
  initial,
  categories,
  currency,
  onSubmit,
  onSaved,
  onDelete,
}: {
  fixedCurrency?: boolean;
  initial?: TransactionInput;
  categories: Category[];
  /** Moneda principal de la lista: la de un movimiento nuevo. */
  currency: CurrencyCode;
  onSubmit: (input: TransactionInput) => Promise<Result>;
  /** Tras guardar y mostrar el ✓: cerrar el drawer y avisar. */
  onSaved?: () => void;
  onDelete?: () => Promise<void>;
}) {
  const t = useT();
  const locale = useLocale();
  const [amount, setAmount] = useState(
    initial
      ? formatAmountInput(initial.amountCents, initial.currency, locale)
      : "",
  );
  const [currencyCode, setCurrencyCode] = useState(
    initial?.currency ?? currency,
  );
  const [date, setDate] = useState(initial?.date ?? toISODate(new Date()));
  const [kind, setKind] = useState(initial?.kind ?? "expense");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [deleting, startDelete] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const amountCents = parseAmount(amount);
    if (amountCents === null) {
      setError(t.transactionForm.invalidAmount);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onSubmit({
        amountCents,
        currency: currencyCode,
        date,
        kind,
        categoryId: categoryId || null,
        note: note.trim(),
      });
      if (!result.ok) {
        setError(t.errors[result.error]);
        return;
      }
      setSaved(true);
      await pause(SAVED_FEEDBACK_MS);
      onSaved?.();
    });
  }

  const expenses = categories.filter((c) => c.kind === "expense");
  const incomes = categories.filter((c) => c.kind === "income");

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex gap-3">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t.transactionForm.amount}
          </span>
          <AmountInput
            value={amount}
            onChange={setAmount}
            currency={currencyCode}
            required
            autoFocus={!initial}
            className="h-11 text-lg font-bold"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t.transactionForm.currency}
          </span>
          {fixedCurrency ? (
            <span className="p-3">{currencyCode}</span>
          ) : (
            <CurrencySelect
              value={currencyCode}
              onChange={setCurrencyCode}
              compact
              className="w-24"
            />
          )}
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t.transactionForm.date}</span>
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
          className="h-11"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">
          {t.transactionForm.category}
        </span>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={selectClassName}
        >
          <option value="">{t.common.uncategorized}</option>
          <optgroup label={t.common.expenses}>
            {expenses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.name}
              </option>
            ))}
          </optgroup>
          {incomes.length > 0 && (
            <optgroup label={t.common.incomes}>
              {incomes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {!categoryId && !initial?.categoryId && (
        <KindSelect value={kind} onChange={setKind} />
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t.transactionForm.note}</span>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={t.common.optional}
          className="h-11"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <FormFooter
        submitLabel={initial ? t.common.saveChanges : t.transactionForm.add}
        pending={pending || deleting}
        saved={saved}
        deleteLabel={t.transactionForm.delete}
        onDelete={onDelete && (() => startDelete(onDelete))}
      />
    </form>
  );
}
