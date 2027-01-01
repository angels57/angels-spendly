"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { analyticsText } from "@/i18n/analytics";
import { useLocale } from "@/i18n/provider";
import { dateLocale } from "@/lib/dates";
import type { Report } from "@/lib/analytics/load";

export function useText() {
  return analyticsText[useLocale()].panel;
}

/** Nombre legible de un código. Uno desconocido se muestra tal cual. */
export function useCode() {
  const { codes } = useText();
  return (code: string) =>
    (codes as Partial<Record<string, string>>)[code] ?? code;
}

export function useFormat() {
  const locale = dateLocale(useLocale());
  const t = useText();
  const number = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Bogota",
  });
  return {
    number: (value: number) => number.format(value),
    decimal: (value: number) => decimal.format(value),
    percent: (value: number | null) =>
      value === null ? t.noData : percent.format(value),
    time: (value: string) => time.format(new Date(value)),
    duration: (ms: number) => {
      const seconds = Math.round(ms / 1000);
      return seconds < 60
        ? `${seconds} s`
        : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
    },
  };
}

export function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 text-sm">
      <div>
        <h2 className="text-base font-extrabold">{title}</h2>
        {hint && <p className="text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function Loaded<T>({
  report,
  children,
}: {
  report: Report<T> | null;
  children: (data: T) => ReactNode;
}) {
  const t = useText();
  if (!report) return <Skeleton className="h-40 rounded-2xl" />;
  if (report.status !== "ready")
    return (
      <p role="alert" className="rounded-2xl border bg-card p-4">
        {t[report.status]}
      </p>
    );
  return children(report.data);
}

export const cell = "px-2 py-2 text-left align-top first:pl-0 last:pr-0";
export const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-base md:text-sm";
