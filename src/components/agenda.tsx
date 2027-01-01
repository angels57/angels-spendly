"use client";
import { BACK, VioletCard, RowMotion } from "@/components/page-motion";
import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  CalendarDays,
  Wifi,
  Zap,
  Play,
  Wallet,
  ChevronLeft,
  ChevronRight,
  House,
  Bike,
  Landmark,
  Smartphone,
  Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { agenda } from "@/i18n/agenda";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";
import {
  formatAmountInput,
  formatMoney,
  toCents,
  type CurrencyCode,
} from "@/lib/money";
import { monthStart, schedule, weekAhead } from "@/lib/agenda";
import { shift } from "@/lib/period-report";
import { fromISODate } from "@/lib/dates";
import type { RecurringRow } from "@/lib/data";
import {
  recordPayment,
  linkPayment,
} from "@/app/[lang]/(app)/recurring/actions";
import { Dialog, DialogTitle, DialogContent } from "./ui/dialog";
import { savedToast, undoToast } from "./undo-toast";
export type Entry = {
  id: string;
  amount: number;
  currency: string;
  occurred_on: string;
  recurring_id: string | null;
  agenda_due: string | null;
  note: string;
  source: string;
};
import { AmountInput } from "./amount-input";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { parseAmount } from "@/lib/parser";
import { outstanding, type PersonalLoan } from "@/lib/personal";
import {
  deletePersonal,
  recordPersonal,
} from "@/app/[lang]/(app)/personal-actions";

export type Debts = {
  personal: PersonalLoan[] | null;
  credits: {
    name: string;
    rule_id: string | null;
    installment: number;
    tracking_from: string;
  }[];
  href: string;
};
type Event = {
  day: string;
  r: Pick<
    RecurringRow,
    "id" | "amountCents" | "currency" | "note" | "nextRun" | "category"
  >;
  rule?: RecurringRow;
  loan?: PersonalLoan;
  credit?: Debts["credits"][number];
};
export function Agenda({
  today,
  entries,
  debts,
  rules,
  currency,
  back,
  edit,
}: {
  today: string;
  entries: Entry[];
  debts: Debts;
  rules: RecurringRow[];
  currency: CurrencyCode;
  back: string;
  edit: (r?: RecurringRow) => void;
}) {
  const dict = useT(),
    to = useLocalHref();
  const l = useLocale(),
    t = agenda[l],
    fmt = (n: number, c: string = currency) => formatMoney(n, c, l),
    date = (s: string) =>
      fromISODate(s).toLocaleDateString(l, { month: "short", day: "numeric" });
  const [offset, setOffset] = useState(0),
    [chosen, choose] = useState(""),
    [open, set] = useState<Event | null>(null),
    [busy, start] = useTransition();
  const [amount, change] = useState(""),
    [paidOn, changeDate] = useState(today),
    [history, showHistory] = useState(false),
    // Lo que ya estaba al abrir la página no se anima; cambiar de pestaña sí.
    [switched, setSwitched] = useState(false),
    [requestId, retry] = useState("");
  const month = monthStart(today, offset),
    end = monthStart(month, 1),
    tomorrow = shift(today, 1);
  const borrowed = (debts.personal ?? []).filter((x) => x.borrowed);
  const unscheduled = debts.credits.filter(
    (c) => !rules.some((r) => r.id === c.rule_id && r.nextRun),
  );
  const all: Event[] = [
    ...rules.flatMap((r) =>
      schedule(
        r,
        [end, shift(today, 7)].sort()[1],
        new Set(
          entries.flatMap((x) =>
            x.recurring_id === r.id ? [x.agenda_due ?? x.occurred_on] : [],
          ),
        ),
      ).map((day) => ({
        day,
        r,
        rule: r,
        credit: debts.credits.find((c) => c.rule_id === r.id),
      })),
    ),
    ...borrowed
      .filter((x) => outstanding(x) > 0)
      .map((loan) => ({
        day: loan.due ?? "",
        loan,
        r: {
          id: loan.id,
          note: loan.person,
          amountCents: outstanding(loan),
          currency,
          nextRun: loan.due,
          category: null,
        },
      })),
  ].sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999"));
  const sums = (events: Event[]) =>
    Array.from(new Set(events.map((x) => x.r.currency)))
      .map((c) =>
        fmt(
          events.reduce(
            (s, x) => s + (x.r.currency === c ? x.r.amountCents : 0),
            0,
          ),
          c,
        ),
      )
      .join(" + ") || fmt(0);
  const late = all.filter((x) => x.day && x.day < today);
  const week = [...late, ...weekAhead(all, today)],
    dayTitle = (day: string) =>
      (day === today
        ? t.today + " · "
        : day === tomorrow
          ? t.tomorrow + " · "
          : day < today
            ? t.late + " · "
            : "") + date(day);
  const visible = all.filter((x) =>
    chosen
      ? x.day === chosen
      : (!x.day && !offset) ||
        ((x.day >= month || (!offset && x.day < today)) &&
          x.day < (offset ? end : [end, shift(today, 7)].sort()[1])),
  );
  const transactions = [
    ...entries,
    ...borrowed.flatMap((loan) =>
      loan.payments.map((x, i) => ({
        id: x.id ?? loan.id + "-" + i,
        amount: x.cents / 100,
        currency,
        occurred_on: x.paid,
        recurring_id: loan.id,
        agenda_due: loan.due,
        note: loan.person,
        source: "personal",
      })),
    ),
  ].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  const paid = transactions.filter(
    (x) =>
      x.recurring_id &&
      (chosen
        ? x.occurred_on === chosen
        : x.occurred_on >= month && x.occurred_on < end),
  );
  const label = (r: Event["r"]) => r.note || r.category?.name || t.unassigned;
  const cents = parseAmount(amount);
  function begin(event: Event) {
    change(formatAmountInput(event.r.amountCents, event.r.currency, l));
    changeDate(today);
    retry(crypto.randomUUID());
    set(event);
  }
  function submit() {
    if (!open || !cents || busy) return;
    const { loan, r, day } = open;
    start(async () => {
      try {
        const ok = loan
          ? await recordPersonal(
              { loan: loan.id, person: loan.person, borrowed: true, cents },
              requestId,
              currency,
            )
          : await recordPayment(r.id, day, paidOn, cents, r.currency);
        if (ok) {
          set(null);
          choose("");
          setOffset(0);
          const message =
            label(r) + " · " + fmt(cents, r.currency) + " · " + t.saved;
          if (typeof ok === "object" && ok.id) savedToast(message, ok.id, dict);
          else undoToast(message, () => deletePersonal(requestId), dict);
          return;
        }
      } catch {}
      toast.error(t.failure);
    });
  }
  const candidates =
    open && open.rule
      ? entries.filter(
          (x) =>
            !x.recurring_id &&
            !x.agenda_due &&
            x.currency === open.r.currency &&
            toCents(x.amount) === open.r.amountCents &&
            x.occurred_on >= shift(open.day, -31) &&
            x.occurred_on <= today &&
            (!open.credit || x.occurred_on >= open.credit.tracking_from),
        )
      : [];
  const monday = (s: string) => shift(s, -((fromISODate(s).getDay() + 6) % 7));
  // At the end of a month the next days, still in the 7-day total, show too.
  const lastDay = shift(
    monday(
      offset ? shift(end, -1) : [shift(end, -1), shift(today, 6)].sort()[1],
    ),
    6,
  );
  function cell(day: string) {
    const pending = all.some((x) => x.day === day),
      done = transactions.some((x) => x.recurring_id && x.occurred_on === day);
    return (
      <button
        key={day}
        onClick={() => choose(chosen === day ? "" : day)}
        data-private
        aria-pressed={chosen === day}
        aria-current={day === today ? "date" : undefined}
        aria-label={
          date(day) +
          (pending ? " " + t.pending : "") +
          (done ? " " + t.registered : "")
        }
        className={
          (day === today ? "is-today " : "") +
          (day >= end ? "is-next " : "") +
          (pending ? "is-due" : done ? "is-paid" : "")
        }
      >
        {Number(day.slice(-2))}
      </button>
    );
  }
  return (
    <div className="v4">
      <div className="v4-title">
        <Link transitionTypes={BACK} href={back} aria-label={t.rules}>
          <ArrowLeft />
        </Link>
        <h1>{t.title}</h1>
        <button className="v4-add" aria-label={t.add} onClick={() => edit()}>
          <Plus size={18} />
          <span>{t.add}</span>
        </button>
      </div>
      <VioletCard>
        <div className="payment-summary">
          <div>
            <span>
              {t.horizon}
              {late.length > 0 && " · " + t.overdue}
            </span>
            <strong className="v4-sum">{sums(week)}</strong>
          </div>
          <span>
            {t.pending} · {week.length}
          </span>
        </div>
      </VioletCard>
      <details className="payment-calendar">
        <summary>
          <CalendarDays size={18} />
          {t.calendar}
          <ChevronRight size={18} />
        </summary>
        <div className="v4-calendar">
          <div className="v4-month">
            <button
              aria-label={dict.filters.previousMonth}
              disabled={offset <= -11}
              onClick={() => {
                choose("");
                setOffset(offset - 1);
              }}
            >
              <ChevronLeft />
            </button>
            <button
              onClick={() => {
                choose("");
                setOffset(0);
              }}
            >
              <span className="block first-letter:uppercase">
                {fromISODate(month).toLocaleDateString(l, {
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </button>
            <button
              aria-label={dict.filters.nextMonth}
              disabled={offset >= 12}
              onClick={() => {
                choose("");
                setOffset(offset + 1);
              }}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="v4-days">
            {Array.from({ length: 7 }, (_, i) => (
              <small key={i}>
                {fromISODate(
                  shift(monday(offset ? month : today), i),
                ).toLocaleDateString(l, {
                  weekday: "short",
                })}
              </small>
            ))}
          </div>
          <div className="v4-days v4-week">
            {Array.from({ length: 7 }, (_, i) =>
              cell(shift(monday(offset ? month : today), i)),
            )}
          </div>
          <div key={month} className="v4-days v4-full animate-swap-in">
            {Array.from({ length: 49 }, (_, i) => {
              const d = shift(monday(month), i);
              return d < month ? (
                <span key={i} />
              ) : d <= lastDay ? (
                cell(d)
              ) : null;
            })}
          </div>
          <div className="v4-key">
            <span data-due>{t.pending}</span>
            <span>{t.registered}</span>
          </div>
        </div>
      </details>
      <div className="flex border-b">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            aria-pressed={history === v}
            className="min-h-12 flex-1 border-b-3 border-transparent font-bold text-muted-foreground transition-colors aria-pressed:border-primary aria-pressed:text-foreground"
            onClick={() => {
              showHistory(v);
              setSwitched(true);
            }}
          >
            {v ? t.paid : t.pending}
          </button>
        ))}
      </div>
      {(chosen || offset !== 0) && (
        <button
          className="v4-clear"
          onClick={() => {
            choose("");
            setOffset(0);
          }}
        >
          {chosen ? date(chosen) : month.slice(0, 7)} · {t.all} ×
        </button>
      )}
      {!debts.personal && <p role="alert">{t.unavailable}</p>}
      <div
        key={String(history)}
        className={switched ? "animate-swap-in" : undefined}
        style={{ ["--from" as string]: history ? "14px" : "-14px" }}
      >
        {!history ? (
          <>
            {!visible.length && (
              <p className="py-4 text-muted-foreground">{t.none}</p>
            )}
            {visible.map((event) => {
              const { day, r, loan, credit } = event,
                name = label(r);
              const Icon = loan
                ? Wallet
                : credit
                  ? Landmark
                  : /internet|wifi/i.test(name)
                    ? Wifi
                    : /bici|moto|bike/i.test(name)
                      ? Bike
                      : /casa|arriendo|rent|home/i.test(name)
                        ? House
                        : /energ|luz/i.test(name)
                          ? Zap
                          : /netflix/i.test(name)
                            ? Play
                            : /claro|movil|phone/i.test(name)
                              ? Smartphone
                              : /cuota|cr.dito|caja|banco|loan/i.test(name)
                                ? Landmark
                                : Repeat;
              const current = !event.rule || day === r.nextRun;
              return (
                <RowMotion key={r.id + day}>
                  <button
                    data-private
                    className="v4-row payment-row"
                    onClick={() => begin(event)}
                  >
                    <i>
                      <Icon />
                    </i>
                    <span className="min-w-0 wrap-anywhere">
                      {name}
                      <small className="block">
                        {day ? dayTitle(day) : t.undated}
                        {loan
                          ? " · " + t.personal
                          : credit && credit.name !== name
                            ? " · " + credit.name
                            : ""}
                      </small>
                    </span>
                    <b>{fmt(r.amountCents, r.currency)}</b>
                    {current ? (
                      <span className="payment-action">{t.pay}</span>
                    ) : (
                      <ChevronRight />
                    )}
                  </button>
                </RowMotion>
              );
            })}
            {!chosen && !offset && unscheduled.length > 0 && (
              <section className="mt-5">
                <h2>{t.credits}</h2>
                {unscheduled.map((c) => (
                  <Link key={c.name} href={debts.href} className="v4-row">
                    <Landmark />
                    <span>
                      {c.name}
                      <small className="block">{t.installment}</small>
                    </span>
                    <b>{fmt(toCents(c.installment))}</b>
                    <ChevronRight />
                  </Link>
                ))}
              </section>
            )}
          </>
        ) : (
          <>
            {!paid.length && (
              <p className="py-4 text-muted-foreground">{t.empty}</p>
            )}
            {paid.map((x) => {
              const row = (
                <>
                  <span>
                    {x.note || date(x.occurred_on)}
                    <small>
                      {x.note ? date(x.occurred_on) + " · " : ""}
                      {x.agenda_due && x.agenda_due > x.occurred_on
                        ? t.early + " → " + date(x.agenda_due)
                        : x.source === "recurring"
                          ? t.auto
                          : t.registeredOne}
                    </small>
                  </span>
                  <strong>{fmt(toCents(x.amount), x.currency)}</strong>
                </>
              );
              // Loan payments are not transactions, so there is nothing to open.
              return x.source === "personal" ? (
                <div key={x.id} className="v4-row">
                  {row}
                </div>
              ) : (
                <Link
                  key={x.id}
                  className="v4-row"
                  href={to(
                    "/transactions?month=" +
                      x.occurred_on.slice(0, 7) +
                      (x.note ? "&q=" + encodeURIComponent(x.note) : ""),
                  )}
                >
                  {row}
                  <ChevronRight />
                </Link>
              );
            })}
          </>
        )}
      </div>
      <Dialog
        open={!!open}
        onOpenChange={(v) => {
          if (!v && !busy) set(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-auto max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:pb-8">
          <DialogTitle>{t.record}</DialogTitle>
          {open && (
            <>
              <div>
                <b className="text-lg">{label(open.r)}</b>
                <p>{open.day ? dayTitle(open.day) : t.undated}</p>
              </div>
              {!open.rule || open.day === open.r.nextRun ? (
                <form
                  className="grid gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <label className="grid gap-1">
                    {t.amount} · {open.r.currency}
                    <AmountInput
                      value={amount}
                      onChange={change}
                      currency={open.r.currency}
                      disabled={busy}
                      className="h-11 font-bold"
                    />
                  </label>
                  <label className="grid gap-1">
                    {t.date}
                    <Input
                      type="date"
                      className="h-11"
                      value={paidOn}
                      min={open.credit?.tracking_from}
                      max={today}
                      required
                      disabled={busy || !!open.loan}
                      onChange={(e) => changeDate(e.target.value)}
                    />
                  </label>
                  <p className="text-muted-foreground">
                    {open.loan ? t.reduce : t.notice}
                  </p>
                  {open.credit && (
                    <Link className="text-primary" href={debts.href}>
                      {t.allocation}
                    </Link>
                  )}
                  <Button
                    className="h-12 text-base font-bold"
                    disabled={
                      busy ||
                      !cents ||
                      cents < 1 ||
                      cents > (open.loan ? open.r.amountCents : 9999999999)
                    }
                    type="submit"
                  >
                    {t.submit}
                  </Button>
                </form>
              ) : (
                <p>{t.previous}</p>
              )}
              {open.day === open.r.nextRun && candidates.length > 0 && (
                <>
                  <h3>{t.link}</h3>
                  <p>{t.select}</p>
                  {candidates.map((x) => (
                    <button
                      className="v4-row"
                      key={x.id}
                      disabled={busy}
                      onClick={() => {
                        if (confirm(t.confirm))
                          start(async () => {
                            try {
                              if (
                                await linkPayment(open.r.id, open.day, x.id)
                              ) {
                                set(null);
                                return;
                              }
                            } catch {}
                            toast.error(t.error);
                          });
                      }}
                    >
                      {date(x.occurred_on)} · {x.note || t.unassigned} ·{" "}
                      {fmt(toCents(x.amount), x.currency)}
                    </button>
                  ))}
                </>
              )}
              {open.rule && (
                <button
                  className="v4-clear"
                  onClick={() => {
                    set(null);
                    edit(open.rule);
                  }}
                >
                  {t.edit}
                </button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
