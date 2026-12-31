import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  CircleCheck,
  TriangleAlert,
} from "lucide-react";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { runwayCopy } from "@/i18n/runway";
import { runway, simulate, type Upcoming, type Outlook } from "@/lib/outlook";
import { formatMoney } from "@/lib/money";
import { dateLocale, fromISODate } from "@/lib/dates";
import { copy } from "@/i18n/outlook";
import { Input } from "./ui/input";

export function Runway({
  today,
  balance,
  savings,
  wantsLeft,
  dues,
  p,
  currency,
  question,
  setQuestion,
}: {
  today: string;
  balance: number;
  savings: number;
  wantsLeft: number | null;
  dues: Upcoming[];
  p: NonNullable<Outlook["projection"]>;
  currency: string;
  question: string;
  setQuestion: (s: string) => void;
}) {
  const locale = useLocale(),
    to = useLocalHref(),
    t = runwayCopy[locale];
  const money = (n: number) => formatMoney(n, currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const amount = simulate(question, currency);
  const { days, last, first, payday } = runway(
    today,
    balance,
    savings,
    dues,
    p,
    amount ?? 0,
  );
  const overBudget = p.margin < (amount ?? 0);
  const wantsShort =
    amount && wantsLeft !== null ? Math.max(0, amount - wantsLeft) : 0;
  const bills = days.flatMap((d) => d.bills);
  const line = (label: string, value: number) => (
    <div className="flex flex-wrap justify-between gap-x-2 py-1">
      <span>{label}</span>
      <b className={value < 0 ? "text-destructive" : ""}>{money(value)}</b>
    </div>
  );
  return (
    <>
      <section
        className="rounded-2xl bg-hero p-4 text-white sm:p-5"
        aria-live="polite"
      >
        <p>
          {copy[locale].closing} · {date(last.day)}
          {amount ? " · " + copy[locale].withPurchase : ""}
        </p>
        <strong className="text-3xl font-extrabold">
          {money(last.protectedBalance)}
        </strong>
        <p className="mt-1 text-xs">
          {t.reserve} · {money(savings)}
        </p>
        <div className="mt-3 flex items-center gap-2 border-t border-white/30 pt-3 font-bold">
          {first ? (
            <>
              <TriangleAlert className="shrink-0" size={18} />
              {t.risk} · {date(first.day)} · {money(-first.protectedBalance)}
            </>
          ) : (
            <>
              {wantsShort || overBudget ? (
                <TriangleAlert className="shrink-0" size={18} />
              ) : (
                <CircleCheck className="shrink-0" size={18} />
              )}
              {wantsShort
                ? copy[locale].overWants(money(wantsShort))
                : overBudget
                  ? copy[locale].alert
                  : t.covered}
            </>
          )}
        </div>
        {p.limited && <p className="mt-1 text-xs">{t.limited}</p>}
      </section>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 sm:gap-6">
        <section className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-bold">
              <CalendarDays size={17} className="text-primary" />
              {t.bills}
            </h3>
            <b>{money(p.due)}</b>
          </div>
          {!bills.length && (
            <p className="py-2 text-muted-foreground">{t.empty}</p>
          )}
          {bills.map((d, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-x-2 border-b py-2"
            >
              <div>
                <b>{d.label}</b>
                <small className="block text-muted-foreground">
                  {d.day < today ? t.overdue + " · " : ""}
                  {d.day === today ? t.today : date(d.day)}
                </small>
              </div>
              <b>{money(d.cents)}</b>
            </div>
          ))}
          {payday.length > 0 && (
            <details>
              <summary className="cursor-pointer py-3">
                {t.payday} · {date(p.payday)}
              </summary>
              {payday.map((bill, i) => (
                <div key={i}>{line(bill.label, bill.cents)}</div>
              ))}
            </details>
          )}
          <Link
            className="flex min-h-11 items-center font-bold text-primary"
            href={to("/recurring")}
          >
            {t.calendar}
            <ChevronRight size={16} />
          </Link>
          <details>
            <summary className="cursor-pointer py-3 font-bold">
              {t.daily}
            </summary>
            {days.map((d) => (
              <div key={d.day}>{line(date(d.day), d.protectedBalance)}</div>
            ))}
            <p className="mt-2 text-xs text-muted-foreground">{t.basis}</p>
          </details>
        </section>
        <section className="min-w-0 border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
          <label className="grid gap-2 font-bold">
            {t.amount}
            <Input
              className="h-11 text-base font-normal"
              value={question}
              maxLength={80}
              placeholder={copy[locale].hint}
              aria-invalid={!!question && !amount}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
          {amount ? (
            <>
              <div className="mt-3 rounded-xl bg-primary/8 p-3">
                <h3 className="mb-1 font-bold text-primary">{t.compare}</h3>
                {line(t.now, last.protectedBalance)}
                {line(t.defer, last.protectedBalance + amount)}
              </div>

              <button
                className="min-h-11 cursor-pointer font-bold text-primary"
                onClick={() => setQuestion("")}
              >
                {t.reset}
              </button>
            </>
          ) : (
            question && <p role="alert">{copy[locale].invalid}</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{t.note}</p>
        </section>
      </div>
    </>
  );
}
