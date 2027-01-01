"use client";

import { useState, useTransition, useRef } from "react";
import { Repeat, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { SAVED_FEEDBACK_MS, pause, useArrivals } from "@/lib/motion";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/amount-input";
import { FormFooter } from "@/components/form-footer";
import { KindSelect, selectClassName } from "@/components/transaction-form";
import {
  createRecurring,
  deleteRecurring,
  restoreRecurring,
  updateRecurring,
} from "@/app/[lang]/(app)/recurring/actions";
import type { Category, RecurringRow } from "@/lib/data";
import { dayLabel } from "@/lib/dates";
import { CurrencySelect } from "@/components/currency-select";
import { formatAmountInput, formatMoney, type CurrencyCode } from "@/lib/money";
import { parseAmount, toISODate } from "@/lib/parser";
import { describeRecurrence, monthDayLabel } from "@/lib/recurrence";
import {
  FREQUENCIES,
  LAST_DAY_OF_MONTH,
  recurringInputSchema,
  NO_CATEGORY_COLOR,
  SEMIMONTHLY_FIRST_DAY_MAX,
  type Frequency,
} from "@/lib/schemas";
import { useT, useLocale } from "@/i18n/provider";
import { toErrorCode } from "@/i18n/errors";

type Editing = { mode: "new" } | { mode: "edit"; rule: RecurringRow };

import { Agenda, type Entry } from "./agenda";
export function RecurringManager({
  back,
  today,
  debts,
  entries,
  rules,
  categories,
  currency,
}: {
  back: string;
  today: string;
  debts: import("./agenda").Debts;
  entries: Entry[];
  rules: RecurringRow[];
  categories: Category[];
  currency: CurrencyCode;
}) {
  const t = useT();
  const locale = useLocale();
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  const { fresh } = useArrivals(rules);
  const active = rules
    .filter((r) => r.nextRun !== null)
    .sort((a, b) => String(a.nextRun).localeCompare(String(b.nextRun)));
  const finished = rules.filter((r) => r.nextRun === null);

  return (
    <div className="rules-page flex flex-col gap-6 pb-8">
      <Agenda
        {...{ rules, currency, today, entries, debts, back }}
        edit={(rule) =>
          setEditing(rule ? { mode: "edit", rule } : { mode: "new" })
        }
      />
      <details>
        <summary className="cursor-pointer py-3 font-bold text-primary">
          {t.recurring.title}
        </summary>
        <p>{t.recurringForm.intro}</p>
        {[
          { title: t.recurringForm.active, items: active },
          { title: t.recurringForm.finished, items: finished },
        ].map(
          (section) =>
            section.items.length > 0 && (
              <section key={section.title} className="flex flex-col gap-1">
                <h2 className="px-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {section.title}
                </h2>
                <ul>
                  {section.items.map((r) => (
                    <li
                      key={r.id}
                      className={cn(
                        "grid grid-rows-[1fr]",
                        fresh.has(r.id) && "animate-row-in",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setEditing({ mode: "edit", rule: r })}
                        className="flex min-h-0 w-full pressable items-center gap-3 overflow-hidden rounded-2xl px-1 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                      >
                        <span
                          className="flex size-10 shrink-0 items-center justify-center rounded-2xl text-lg"
                          style={{
                            background: r.category?.color ?? NO_CATEGORY_COLOR,
                          }}
                        >
                          {r.category?.emoji ?? "🔁"}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-semibold">
                            {r.note?.trim() ||
                              r.category?.name ||
                              t.common.uncategorized}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {describeRecurrence(
                              r.frequency,
                              r.startDate,
                              locale,
                              r,
                            )}
                            {r.nextRun
                              ? t.recurringForm.next(
                                  dayLabel(r.nextRun, locale),
                                )
                              : r.endDate &&
                                t.recurringForm.ended(
                                  dayLabel(r.endDate, locale),
                                )}
                          </span>
                        </span>
                        <span
                          className={`font-bold tabular-nums ${r.kind === "income" ? "text-income" : ""}`}
                        >
                          {r.kind === "income" ? "+" : "−"}
                          {formatMoney(r.amountCents, r.currency, locale)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}

        {rules.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
            <Repeat className="size-8" />
            {t.recurringForm.empty}
          </div>
        )}
      </details>
      <Drawer open={editing !== null} onOpenChange={(open) => !open && close()}>
        <DrawerContent className="mx-auto max-w-md">
          <DrawerHeader>
            <DrawerTitle className="text-lg font-bold">
              {editing?.mode === "edit"
                ? t.recurringForm.editTitle
                : t.recurringForm.newTitle}
            </DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-4">
            {editing && (
              <RecurringForm
                key={editing.mode === "edit" ? editing.rule.id : "new"}
                rule={editing.mode === "edit" ? editing.rule : null}
                categories={categories}
                currency={currency}
                onDone={close}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function RecurringForm({
  rule,
  categories,
  currency,
  onDone,
}: {
  rule: RecurringRow | null;
  categories: Category[];
  currency: CurrencyCode;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [note, setNote] = useState(rule?.note ?? "");
  const [amount, setAmount] = useState(
    rule ? formatAmountInput(rule.amountCents, rule.currency, locale) : "",
  );
  const [currencyCode, setCurrencyCode] = useState(rule?.currency ?? currency);
  const [kind, setKind] = useState(rule?.kind ?? "expense");
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? "");
  const [frequency, setFrequency] = useState<Frequency>(
    rule?.frequency ?? "monthly",
  );
  // La quincena más común: el 15 y el último día del mes.
  const [firstDay, setFirstDay] = useState(rule?.firstDay ?? 15);
  const [secondDay, setSecondDay] = useState(
    rule?.secondDay ?? LAST_DAY_OF_MONTH,
  );
  const semimonthly = frequency === "semimonthly";
  const [startDate, setStartDate] = useState(
    rule?.startDate ?? toISODate(new Date()),
  );
  const [endDate, setEndDate] = useState(rule?.endDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState(false);
  const amountInput = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const amountCents = parseAmount(amount);
    if (amountCents === null) {
      setAmountError(true);
      amountInput.current?.focus();
      return;
    }
    const parsed = recurringInputSchema.safeParse({
      amountCents,
      currency: currencyCode,
      kind,
      categoryId: categoryId || null,
      note,
      frequency,
      startDate,
      endDate: endDate || null,
      firstDay: semimonthly ? firstDay : null,
      secondDay: semimonthly ? secondDay : null,
    });
    if (!parsed.success) {
      setError(t.errors[toErrorCode(parsed.error.issues[0]?.message)]);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = rule
        ? await updateRecurring(rule.id, parsed.data)
        : await createRecurring(parsed.data);
      if (!result.ok) {
        setError(t.errors[result.error]);
        return;
      }
      setSaved(true);
      await pause(SAVED_FEEDBACK_MS);
      toast.success(
        rule
          ? t.recurringForm.saved
          : result.generated
            ? t.recurringForm.createdWith(result.generated)
            : t.recurringForm.created,
      );
      onDone();
    });
  }

  function remove() {
    if (!rule) return;
    startTransition(async () => {
      const result = await deleteRecurring(rule.id);
      if (!result.ok) {
        setError(t.errors[result.error]);
        return;
      }
      onDone();
      toast(t.recurringForm.deleted(rule.note), {
        description: t.recurringForm.keptTransactions,
        duration: 8000,
        action: {
          label: t.common.undo,
          onClick: async () => {
            const restored = await restoreRecurring(result.data);
            if (!restored.ok) toast.error(t.errors[restored.error]);
          },
        },
      });
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t.recurringForm.name}</span>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={t.recurringForm.namePlaceholder}
          className="h-11"
        />
      </label>
      <div className="flex gap-3">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t.recurringForm.amount}
          </span>
          <AmountInput
            value={amount}
            onChange={(value) => {
              setAmountError(false);
              setAmount(value);
            }}
            ref={amountInput}
            aria-invalid={amountError}
            aria-describedby={amountError ? "recurring-amount" : undefined}
            currency={currencyCode}
            className="h-11 font-bold"
          />
          {amountError && (
            <span
              id="recurring-amount"
              role="alert"
              className="text-sm text-destructive"
            >
              {t.recurringForm.invalidAmount}
            </span>
          )}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t.recurringForm.currency}
          </span>
          <CurrencySelect
            value={currencyCode}
            onChange={setCurrencyCode}
            compact
            className="w-24"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">
          {t.recurringForm.category}
        </span>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={selectClassName}
        >
          <option value="">{t.common.uncategorized}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.name}
            </option>
          ))}
        </select>
      </label>
      {!categoryId && !rule?.categoryId && (
        <KindSelect value={kind} onChange={setKind} />
      )}
      <div className="flex gap-3">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t.recurringForm.repeats}
          </span>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as Frequency)}
            disabled={rule !== null}
            className={selectClassName}
          >
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t.recurringForm.frequency[f]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-semibold">{t.recurringForm.from}</span>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={rule !== null}
            className="h-11"
          />
        </label>
      </div>
      {semimonthly && (
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="text-sm font-semibold">
              {t.recurringForm.firstDay}
            </span>
            <select
              value={firstDay}
              onChange={(e) => {
                const day = Number(e.target.value);
                setFirstDay(day);
                if (secondDay <= day) setSecondDay(LAST_DAY_OF_MONTH);
              }}
              disabled={rule !== null}
              className={selectClassName}
            >
              {monthDays(1, SEMIMONTHLY_FIRST_DAY_MAX).map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="text-sm font-semibold">
              {t.recurringForm.secondDay}
            </span>
            <select
              value={secondDay}
              onChange={(e) => setSecondDay(Number(e.target.value))}
              disabled={rule !== null}
              className={selectClassName}
            >
              {monthDays(firstDay + 1, LAST_DAY_OF_MONTH).map((day) => (
                <option key={day} value={day}>
                  {day === LAST_DAY_OF_MONTH ? t.recurringForm.lastDay : day}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <p className="-mt-2 text-xs text-muted-foreground">
        {describeRecurrence(frequency, startDate, locale, {
          firstDay,
          secondDay,
        })}
        {semimonthly &&
          secondDay < LAST_DAY_OF_MONTH &&
          secondDay > 28 &&
          t.recurringForm.shortMonths(
            secondDay,
            monthDayLabel(LAST_DAY_OF_MONTH, locale),
          )}
        {rule && t.recurringForm.lockedHint}
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="recurring-end" className="text-sm font-semibold">
          {t.recurringForm.until}
        </label>
        <div className="flex gap-2">
          <Input
            id="recurring-end"
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-11"
          />
          {/* El selector de fecha del móvil no deja vaciar el campo. */}
          {endDate && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t.recurringForm.clearEnd}
              onClick={() => setEndDate("")}
              className="size-11 shrink-0"
            >
              <X />
            </Button>
          )}
        </div>
        {!endDate && (
          <span className="text-xs text-muted-foreground">
            {t.recurringForm.noEnd}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <FormFooter
        submitLabel={rule ? t.common.saveChanges : t.recurringForm.create}
        pending={pending}
        saved={saved}
        deleteLabel={t.recurringForm.delete}
        onDelete={rule ? remove : undefined}
      />
    </form>
  );
}

/** [from, from + 1, …, to] */
function monthDays(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
