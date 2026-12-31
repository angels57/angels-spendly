"use client";

import { useState, useTransition } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { deviceEnabled, pendingCurrency } from "@/lib/offline/session";
import type { Scope } from "@/lib/offline/model";
import { toast } from "sonner";
import { CurrencySelect } from "@/components/currency-select";
import { setListCurrency } from "@/app/[lang]/(app)/actions";
import type { CurrencyCode } from "@/lib/money";
import { useT } from "@/i18n/provider";

/** Moneda principal de la lista: la de totales, barras y presupuestos. */
export function CurrencySettings({ scope }: { scope: Scope }) {
  const { currency } = scope;
  const queued = useLiveQuery(
    () =>
      pendingCurrency(scope).catch(() =>
        deviceEnabled() ? ("error" as const) : null,
      ),
    [scope],
  );
  const t = useT();
  const [value, setValue] = useState(currency);
  const [pending, startTransition] = useTransition();

  function change(next: CurrencyCode) {
    const previous = value;
    setValue(next);
    startTransition(async () => {
      try {
        const required = deviceEnabled() ? await pendingCurrency(scope) : null;
        if (required && required !== next) {
          setValue(previous);
          toast.error(
            required === currency
              ? t.settings.currencyPending
              : t.settings.currencyRestore(required),
          );
          return;
        }
      } catch {
        setValue(previous);
        toast.error(t.settings.deviceError);
        return;
      }
      const result = await setListCurrency(next);
      if (!result.ok) {
        setValue(previous);
        toast.error(t.errors[result.error]);
        return;
      }
      toast.success(t.currency.mainSet(t.currencies[next]));
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="list-currency" className="text-sm font-semibold">
        {t.currency.main}
      </label>
      <CurrencySelect
        id="list-currency"
        value={value}
        onChange={change}
        disabled={
          pending ||
          queued === undefined ||
          queued === "error" ||
          queued === currency
        }
        className="w-full"
      />
      {queued && (
        <p role="alert" className="text-sm">
          {queued === "error"
            ? t.settings.deviceError
            : queued === currency
              ? t.settings.currencyPending
              : t.settings.currencyRestore(queued)}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t.currency.mainHint}</p>
      <p className="text-xs text-muted-foreground">{t.currency.budgetHint}</p>
    </div>
  );
}
