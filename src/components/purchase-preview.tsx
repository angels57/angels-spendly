"use client";
import { useState } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import { useLocale, useT } from "@/i18n/provider";
import { currencyDecimals, formatMoney } from "@/lib/money";
import { purchaseCents } from "@/lib/plan-pace";
import { Input } from "./ui/input";

export function PurchasePreview({
  currency,
  remaining,
  categories,
}: {
  currency: string;
  remaining: number;
  categories: { name: string; id: string; left: number | null }[];
}) {
  const { planView: t, pay } = useT();
  const locale = useLocale();
  const [raw, setRaw] = useState("");
  const [id, setId] = useState(categories[0]?.id);
  const category = categories.find((c) => c.id === id) ?? categories[0];
  const amount = purchaseCents(raw, currency, locale);
  const money = (n: number) => formatMoney(n, currency, locale);
  const after = remaining - (amount ?? 0);
  const limit = category?.left;
  return (
    <details
      className="group border-b"
      onToggle={(e) => {
        if (!e.currentTarget.open) setRaw("");
      }}
    >
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-bold text-primary [&::-webkit-details-marker]:hidden">
        <Calculator size={18} />
        {t.simulate}
        <ChevronDown className="ml-auto group-open:rotate-180" size={18} />
      </summary>
      <div className="grid gap-3 pb-4 text-sm">
        <p className="text-muted-foreground">{t.preview}</p>
        {categories.length > 1 && (
          <label className="grid gap-1">
            {t.category}
            <select
              className="h-11 min-w-0 rounded-lg border bg-background px-2 text-base"
              value={category.id}
              onChange={(e) => setId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="grid gap-1">
          {t.amount} · {currency}
          <Input
            inputMode={currencyDecimals(currency) ? "decimal" : "numeric"}
            value={raw}
            placeholder="0"
            autoComplete="off"
            onChange={(e) => setRaw(e.target.value)}
            aria-invalid={!!raw && !amount}
          />
        </label>
        <div aria-live="polite" className="font-bold wrap-anywhere">
          {raw && !amount && <p className="text-destructive">{t.invalid}</p>}
          {amount !== null && (
            <p className={after < 0 ? "text-destructive" : "text-primary"}>
              {pay.wants} · {after < 0 ? t.excess : t.after} ·{" "}
              {money(Math.abs(after))}
            </p>
          )}
          {limit != null && (
            <p className={amount && amount > limit ? "text-destructive" : ""}>
              {category.name} · {t.limit} {money(limit)}
              {amount && amount > limit
                ? " · " + t.excess + " " + money(amount - limit)
                : ""}
            </p>
          )}
        </div>
      </div>
    </details>
  );
}
