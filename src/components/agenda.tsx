"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  CalendarDays,
  Clock3,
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
import { useLocale } from "@/i18n/provider";
import { formatMoney, toCents, type CurrencyCode } from "@/lib/money";
import { monthStart, schedule, weekAhead } from "@/lib/agenda";
import { shift } from "@/lib/period-report";
import { fromISODate } from "@/lib/dates";
import type { RecurringRow } from "@/lib/data";
import { linkPayment } from "@/app/[lang]/(app)/recurring/actions";
import { Dialog, DialogTitle, DialogContent } from "./ui/dialog";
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
type Event = { day: string; r: RecurringRow };
export function Agenda({
  today,
  entries,
  rules,
  currency,
  back,
  edit,
}: {
  today: string;
  entries: Entry[];
  rules: RecurringRow[];
  currency: CurrencyCode;
  back: string;
  edit: (r?: RecurringRow) => void;
}) {
  const l = useLocale(),
    t = agenda[l],
    fmt = (n: number, c: string = currency) => formatMoney(n, c, l),
    date = (s: string) =>
      fromISODate(s).toLocaleDateString(l, { month: "short", day: "numeric" });
  const [offset, setOffset] = useState(0),
    [chosen, choose] = useState(""),
    [open, set] = useState<Event | null>(null),
    [busy, start] = useTransition();
  const month = monthStart(today, offset),
    end = monthStart(month, 1),
    tomorrow = shift(today, 1);
  const all = rules
    .flatMap((r) =>
      schedule(r, [end, shift(today, 7), monthStart(today, 13)].sort()[1]).map(
        (day) => ({ day, r }),
      ),
    )
    .sort((a, b) => a.day.localeCompare(b.day));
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
  const week = weekAhead(all, today),
    next = rules
      .filter((r) => r.kind === "expense" && r.nextRun)
      .map((r) => r.nextRun!)
      .sort()[0],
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
      : (x.day >= month || (!offset && x.day < today)) &&
        x.day < (offset ? end : [end, shift(today, 7)].sort()[1]),
  );
  const paid = entries.filter(
    (x) =>
      x.recurring_id &&
      (chosen
        ? x.occurred_on === chosen
        : x.occurred_on >= month && x.occurred_on < end),
  );
  const label = (r: RecurringRow) => r.note || r.category?.name || t.unassigned;
  const groups = Array.from(new Set(visible.map((x) => x.day)));
  const candidates = open
    ? entries.filter(
        (x) =>
          !x.recurring_id &&
          !x.agenda_due &&
          x.currency === open.r.currency &&
          toCents(x.amount) === open.r.amountCents &&
          x.occurred_on >= shift(open.day, -31) &&
          x.occurred_on <= open.day,
      )
    : [];
  const monday = (s: string) => shift(s, -((fromISODate(s).getDay() + 6) % 7));
  function cell(day: string) {
    const pending = all.some((x) => x.day === day),
      done = entries.some((x) => x.recurring_id && x.occurred_on === day);
    return (
      <button
        key={day}
        onClick={() => choose(chosen === day ? "" : day)}
        aria-pressed={chosen === day}
        aria-label={
          date(day) +
          (pending ? " " + t.pending : "") +
          (done ? " " + t.registered : "")
        }
        className={
          (day === today ? "is-today " : "") +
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
        <Link href={back} aria-label={t.rules}>
          <ArrowLeft />
        </Link>
        <h1>{t.title}</h1>
        <button className="v4-add" aria-label={t.add} onClick={() => edit()}>
          <Plus size={18} />
          <span>{t.add}</span>
        </button>
      </div>
      <div className="v4-banner">
        <div>
          <label>
            <CalendarDays size={19} />
            {t.week}
          </label>
          <strong className="v4-sum">{sums(week)}</strong>
        </div>
        <div>
          <label>
            <Clock3 size={18} />
            {t.next}
          </label>
          <b>{next ? dayTitle(next) : t.none}</b>
          <small>
            {next &&
              all.filter((x) => x.day === next).length +
                " " +
                (all.filter((x) => x.day === next).length === 1
                  ? t.one
                  : t.payments)}
          </small>
        </div>
      </div>
      <div className="v4-grid">
        <div>
          {chosen && (
            <button className="v4-clear" onClick={() => choose("")}>
              {t.all} ×
            </button>
          )}
          {!visible.length && (
            <p className="py-4 text-muted-foreground">{t.none}</p>
          )}
          {groups.map((day) => {
            const rows = visible.filter((x) => x.day === day);
            return (
              <div key={day} className="v4-day">
                <h2>
                  {dayTitle(day)}
                  <small>
                    {rows.length} {rows.length === 1 ? t.one : t.payments}
                  </small>
                </h2>
                {rows.map(({ r }) => {
                  const name = label(r),
                    Icon = /bici|vanti|bike/i.test(name)
                      ? Bike
                      : /casa|rent|home/i.test(name)
                        ? House
                        : /claro|movil|phone/i.test(name)
                          ? Smartphone
                          : /cuota|cr.dito|caja|banco|loan/i.test(name)
                            ? Landmark
                            : Repeat;
                  return (
                    <button
                      className="v4-row"
                      key={r.id}
                      onClick={() => set({ r, day })}
                    >
                      <i
                        data-tone={
                          Icon === Bike
                            ? "green"
                            : Icon === Landmark
                              ? "rose"
                              : Icon === Smartphone
                                ? "blue"
                                : ""
                        }
                      >
                        <Icon />
                      </i>
                      <span>
                        {name}
                        {r.category?.name && r.category.name !== name && (
                          <small>{r.category.name}</small>
                        )}
                      </span>
                      <b>{fmt(r.amountCents, r.currency)}</b>
                      <ChevronRight />
                    </button>
                  );
                })}
              </div>
            );
          })}
          {paid.length > 0 && (
            <details className="v4-fold" key={chosen + month} open={!!chosen}>
              <summary>
                {t.registered} · {paid.length}
              </summary>
              <p className="text-sm text-muted-foreground">{t.help}</p>
              {paid.map((x) => (
                <div key={x.id} className="v4-row">
                  <span>
                    {x.note || date(x.occurred_on)}
                    <small>
                      {x.note ? date(x.occurred_on) + " · " : ""}
                      {x.agenda_due && x.agenda_due > x.occurred_on
                        ? t.early + " → " + date(x.agenda_due)
                        : x.source === "recurring"
                          ? t.auto
                          : t.paid}
                    </small>
                  </span>
                  <strong>{fmt(toCents(x.amount), x.currency)}</strong>
                </div>
              ))}
            </details>
          )}
        </div>
        <div className="v4-calendar">
          <div className="v4-month">
            <button
              aria-label="←"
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
              {fromISODate(month).toLocaleDateString(l, {
                month: "long",
                year: "numeric",
              })}
            </button>
            <button
              aria-label="→"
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
          <div className="v4-days v4-full">
            {Array.from({ length: 42 }, (_, i) => {
              const d = shift(monday(month), i);
              return d < month ? <span key={i} /> : d < end ? cell(d) : null;
            })}
          </div>
          <div className="v4-key">
            <span>● {t.pending}</span> ● {t.registered}
          </div>
        </div>
      </div>
      <Dialog
        open={!!open}
        onOpenChange={(v) => {
          if (!v) set(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-auto">
          <DialogTitle>{open && label(open.r)}</DialogTitle>
          {open && (
            <>
              <b>
                {date(open.day)} · {fmt(open.r.amountCents, open.r.currency)}
              </b>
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
              <button
                className="v4-clear"
                onClick={() => {
                  set(null);
                  edit(open.r);
                }}
              >
                {t.edit}
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
