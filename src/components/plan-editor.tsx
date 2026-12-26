"use client";
import { useState, useTransition } from "react";
import { savePlan } from "@/app/[lang]/(app)/pay-plan";
import { useLocale, useT } from "@/i18n/provider";
import { amounts, margin, planSchema, type Plan } from "@/lib/pay-plan";
import { formatMoney, fromCents, toCents } from "@/lib/money";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function PlanEditor({
  plan,
  listId,
  currency,
  options,
}: {
  plan: Plan | null;
  listId: string;
  currency: string;
  options: { id: string; name: string; emoji: string }[];
}) {
  const t = useT().pay,
    locale = useLocale();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [left, setLeft] = useState(plan ? margin(plan) : 0);
  function read(data: FormData) {
    return Object.fromEntries(
      amounts.map((k) => [k, toCents(Number(data.get(k)))]),
    ) as Pick<Plan, (typeof amounts)[number]>;
  }
  function submit(value: unknown) {
    setError("");
    start(async () => {
      try {
        if (await savePlan(listId, currency, value)) {
          setOpen(false);
          return;
        }
      } catch {}
      setError(t.failed);
    });
  }
  if (!open)
    return (
      <Button
        variant="outline"
        className="w-full"
        onClick={() => {
          setLeft(plan ? margin(plan) : 0);
          setError("");
          setOpen(true);
        }}
      >
        {plan ? t.edit : t.setup}
      </Button>
    );
  return (
    <form
      className="space-y-3 border-t pt-3"
      onChange={(e) => setLeft(margin(read(new FormData(e.currentTarget))))}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const parsed = planSchema.safeParse({
          ...read(data),
          first_day: Number(data.get("first_day")),
          second_day: Number(data.get("second_day")),
          categories: data.getAll("categories"),
        });
        if (!parsed.success) {
          setError(t.check);
          return;
        }
        submit(parsed.data);
      }}
    >
      <fieldset disabled={pending} className="space-y-3">
        <legend className="mb-2 font-bold">{t.days}</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["first_day", "second_day"] as const).map((k, i) => (
            <label key={k}>
              {t[k]}
              <Input
                type="number"
                min={1 + i}
                max={i ? 31 : 27}
                required
                name={k}
                defaultValue={plan?.[k] ?? (i ? 31 : 15)}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t.hint}</p>
        <h3 className="font-bold">
          {t.allocations} · {currency}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {amounts.map((k) => (
            <label key={k}>
              {t[k]}
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                required
                name={k}
                defaultValue={
                  plan ? fromCents(plan[k]) : k === "income" ? "" : 0
                }
              />
            </label>
          ))}
        </div>
        <p
          aria-live="polite"
          className={left < 0 ? "text-destructive" : "font-bold"}
        >
          {t.buffer} · {formatMoney(left, currency, locale)}
        </p>
        <p>{t.select}</p>
        <div className="flex flex-wrap gap-2">
          {options.map((c) => (
            <label
              key={c.id}
              className="flex cursor-pointer items-center gap-2 rounded-xl border p-2 has-checked:border-primary"
            >
              <input
                type="checkbox"
                name="categories"
                value={c.id}
                defaultChecked={plan?.categories.includes(c.id)}
              />
              {c.emoji} {c.name}
            </label>
          ))}
        </div>
        {!options.length && <p>{t.empty}</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={pending || left < 0 || !options.length}
          >
            {t.save}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            {t.cancel}
          </Button>
          {plan && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (window.confirm(t.confirm)) submit(null);
              }}
            >
              {t.remove}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
