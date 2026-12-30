"use client";
import { saveDraft } from "@/lib/offline/submit";
import { useLocalHome } from "./offline-context";
import { loanLabels } from "@/i18n/personal";
import { useRef, useState, useTransition } from "react";
import { useLocale, useT } from "@/i18n/provider";
import {
  changePersonalDue,
  recordPersonal,
} from "@/app/[lang]/(app)/personal-actions";
import { outstanding, type PersonalLoan } from "@/lib/personal";
import { formatMoney } from "@/lib/money";
import { parseAmount } from "@/lib/parser";
import { dateLocale, fromISODate } from "@/lib/dates";
import { shift } from "@/lib/period-report";
import { AmountInput } from "./amount-input";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { toast } from "sonner";

export function PersonalLoans({
  loans,
  currency,
  today,
  balance,
}: {
  loans: PersonalLoan[] | null;
  currency: string;
  today: string;
  balance: number;
}) {
  const local = useLocalHome();
  const t = useT();
  const locale = useLocale(),
    lt = loanLabels[locale];
  const money = (n: number) => formatMoney(n, currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const [selected, select] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, start] = useTransition();
  const retry = useRef({ signature: "", id: "" });
  if (!loans) return <p role="alert">{lt.loanBalancesUnavailable}</p>;
  if (!loans.length) return null;
  const open = loans.filter((l) => outstanding(l) > 0);
  const total = (borrowed: boolean) =>
    open.reduce(
      (s, l) => s + (l.borrowed === borrowed ? outstanding(l) : 0),
      0,
    );
  const pay = total(true),
    receive = total(false);
  const title = lt.personalLoans;
  return (
    <section className="rounded-2xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>
          {lt.iOwe} · {money(pay)}
        </span>
        <span>
          {lt.owedToMe} · {money(receive)}
        </span>
      </div>
      {pay > 0 && (
        <p className="mt-1 text-muted-foreground">
          {lt.afterRepayment} · {money(balance - pay)}
        </p>
      )}
      {open.map((l) => {
        const left = outstanding(l);
        const cents = amount ? parseAmount(amount) : left;
        const action = l.borrowed ? lt.pay : lt.collect;
        return (
          <div
            key={l.id}
            className="mt-3 flex items-center justify-between gap-2 border-t pt-3"
          >
            <div className="min-w-0 wrap-anywhere">
              <b>
                {l.person} · {money(left)}
              </b>
              {open.some(
                (other) => other.id !== l.id && other.person === l.person,
              ) && (
                <p>
                  {date(l.opened)} · {money(l.principal)} · {l.id.slice(-8)}
                </p>
              )}
              <Dialog
                open={!local?.limited && selected === "date" + l.id}
                onOpenChange={(v) => select(v ? "date" + l.id : "")}
              >
                <DialogTrigger
                  disabled={
                    local?.limited || local?.rows.some((row) => row.id === l.id)
                  }
                  className="block min-h-9 text-left underline decoration-dotted underline-offset-4"
                >
                  <span
                    className={
                      l.due && l.due <= shift(today, 1)
                        ? "font-semibold text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    {!l.due
                      ? lt.noDate
                      : l.due < today
                        ? lt.overdue + date(l.due)
                        : l.due === today
                          ? lt.today
                          : l.due === shift(today, 1)
                            ? lt.tomorrow
                            : date(l.due)}
                  </span>
                </DialogTrigger>
                <DialogContent>
                  <DialogTitle>
                    {lt.dueDate} · {l.person}
                  </DialogTitle>
                  <form
                    className="space-y-4"
                    action={async (form) => {
                      const value = String(form.get("due") ?? "");
                      if (
                        await changePersonalDue(l.id, value).catch(() => false)
                      ) {
                        select("");
                        toast.success(lt.loanActivitySaved);
                      } else toast.error(lt.checkDueDate);
                    }}
                  >
                    <input
                      className="w-full rounded-xl border p-3"
                      type="date"
                      aria-label={lt.dueDate}
                      name="due"
                      min={l.opened}
                      defaultValue={l.due ?? ""}
                    />
                    <Button type="submit">{lt.saveDate}</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <Dialog
              open={selected === l.id}
              onOpenChange={(v) => {
                if (!busy) {
                  select(v ? l.id : "");
                  setAmount("");
                }
              }}
            >
              <DialogTrigger className="min-h-11 rounded-xl bg-primary/10 px-4 font-semibold text-primary">
                {action}
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>
                  {action} · {l.person}
                </DialogTitle>
                <p>
                  {date(l.opened)} · {money(l.principal)}
                </p>
                <label>
                  {lt.paymentLeaveBlankToSettle}
                  <AmountInput
                    value={amount}
                    onChange={setAmount}
                    currency={currency}
                    disabled={busy}
                    placeholder={money(left)}
                  />
                </label>
                <Button
                  disabled={busy || !cents || cents > left}
                  onClick={() => {
                    if (!cents) return;
                    const entry = {
                      loan: l.id,
                      person: l.person,
                      borrowed: l.borrowed,
                      cents,
                    };
                    const signature = JSON.stringify(entry);
                    if (retry.current.signature !== signature)
                      retry.current = { signature, id: crypto.randomUUID() };
                    start(async () => {
                      if (
                        await (local
                          ? saveDraft(local.session, {
                              type: "loan",
                              input: entry,
                              id: retry.current.id,
                            })
                          : recordPersonal(
                              entry,
                              retry.current.id,
                              currency,
                            ).catch(() => false))
                      ) {
                        retry.current.signature = "";
                        select("");
                        toast.success(
                          local ? t.offline.saved : lt.paymentSaved,
                        );
                      } else
                        toast.error(
                          local
                            ? t.errors.save_failed
                            : lt.checkTheBalanceAndRetry,
                        );
                    });
                  }}
                >
                  {action} {money(cents ?? 0)}
                </Button>
              </DialogContent>
            </Dialog>
          </div>
        );
      })}
      <details className="mt-3">
        <summary className="cursor-pointer font-semibold text-primary">
          {title} · {lt.history}
        </summary>
        {loans.map((l) => (
          <div key={l.id} className="mt-2 border-t pt-2 wrap-anywhere">
            <b>
              {l.person} · {date(l.opened)} · {l.borrowed ? "+" : "−"}
              {money(l.principal)}
            </b>
            {l.payments.map((p, i) => (
              <p key={i}>
                {date(p.paid)} · {l.borrowed ? "−" : "+"}
                {money(p.cents)}
              </p>
            ))}
          </div>
        ))}
      </details>
    </section>
  );
}
