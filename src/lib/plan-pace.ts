import type { Locale } from "@/i18n/config";
import { currencyDecimals, toCents } from "./money";
import { shift } from "./period-report";
import { payPeriod, type Plan } from "./pay-plan";
import { fromISODate } from "./dates";

const daysBetween = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;

export function pace(
  today: string,
  period: ReturnType<typeof payPeriod>,
  remaining: number,
  spent: number,
  budget: number,
  currency: string,
) {
  const days = daysBetween(today, period.to);
  const length = daysBetween(period.from, period.to);
  const elapsed = length - days + 1;
  const unit = currencyDecimals(currency) === 0 ? 100 : 1;
  return {
    days,
    daily: Math.floor(Math.max(0, remaining) / days / unit) * unit,
    status:
      remaining < 0
        ? "over"
        : remaining === 0
          ? "empty"
          : spent * length > budget * elapsed
            ? "fast"
            : "steady",
  } as const;
}

// Comparar tantos días como existan en ambas quincenas.
export function comparisonWindow(
  today: string,
  period: ReturnType<typeof payPeriod>,
  plan: Pick<Plan, "first_day" | "second_day">,
) {
  const previous = payPeriod(fromISODate(shift(period.from, -1)), plan);
  const days = Math.min(
    daysBetween(previous.from, period.from),
    daysBetween(period.from, today) + 1,
  );
  return {
    days,
    previous: { from: previous.from, to: shift(previous.from, days) },
    current: { from: period.from, to: shift(period.from, days) },
  };
}

export function purchaseCents(value: string, currency: string, locale: Locale) {
  const grouped =
    locale === "es"
      ? /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/
      : /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/;
  if (grouped.test(value))
    value = value.replaceAll(locale === "es" ? "." : ",", "");
  const pattern =
    currencyDecimals(currency) === 0
      ? /^\d{1,10}$/
      : /^\d{1,10}([.,]\d{1,2})?$/;
  if (!pattern.test(value)) return null;
  const amount = toCents(value.replace(",", "."));
  return amount > 0 ? amount : null;
}
