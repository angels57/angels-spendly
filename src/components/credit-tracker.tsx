"use client";
import { useState, useTransition } from "react";
import { useT, useLocale } from "@/i18n/provider";
import { allocate } from "@/app/[lang]/(app)/credit";
import { amortize, type Loan, type Payment } from "@/lib/credits";
import { currencyDecimals, formatMoney, fromCents, toCents } from "@/lib/money";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function CreditTracker({
  loans,
  payments,
}: {
  loans: Loan[];
  payments: Payment[];
}) {
  const t = useT(),
    locale = useLocale(),
    l = t.loan;
  const currency = loans[0].currency;
  const money = (value: number) => formatMoney(value, currency, locale);
  const date = (iso: string) =>
    new Date(iso + "T12:00:00").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const results = loans.map((loan) => ({
    loan,
    ...amortize(
      loan.principal,
      payments.filter((p) => p.credit === loan.name),
    ),
  }));
  return (
    <section className="space-y-3 border-t px-1 pt-5 text-sm">
      <h2 className="flex flex-wrap justify-between gap-2 text-lg font-extrabold">
        <span>{t.pay.credits}</span>
        <span>{money(results.reduce((s, r) => s + r.remaining, 0))}</span>
      </h2>
      <p className="text-sm text-muted-foreground">{l.note}</p>
      {results.map(({ loan, remaining, pending, charges, rows }) => {
        const initial = toCents(loan.principal);
        const choices = payments
          .filter((p) => !p.credit && p.day >= loan.tracking_from)
          .reverse();
        return (
          <article key={loan.name} className="space-y-2 border-t pt-3">
            <div className="flex flex-wrap justify-between gap-1">
              <h3 className="font-semibold">{loan.name}</h3>
              <strong>{money(remaining)}</strong>
            </div>
            <progress
              className="block h-2 w-full accent-primary"
              aria-label={loan.name}
              max={initial || 1}
              value={Math.min(initial, initial - remaining)}
            />
            <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
              <span>
                {l.amortized} {money(initial - remaining)} / {money(initial)}
              </span>
              <span>
                {l.costs} {money(charges)}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <span>
                {money(toCents(loan.installment))} {t.pay.monthly}
              </span>
              {loan.next && (
                <span>
                  {l.next} {date(loan.next)}
                </span>
              )}
            </div>
            {pending > 0 && (
              <p className="rounded-lg bg-muted p-2 font-medium">
                {l.pending} ({pending}) ·{" "}
                {money(
                  rows.reduce(
                    (sum, r) =>
                      r.capital === null ? sum + toCents(r.paid) : sum,
                    0,
                  ),
                )}
              </p>
            )}
            {remaining <= 0 && (
              <p className="text-sm font-semibold">
                {remaining < 0 ? l.over : l.finished}
              </p>
            )}
            {rows
              .slice()
              .reverse()
              .map((p) => (
                <details key={p.tx} className="rounded-xl bg-muted/50 p-2">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm">
                    {date(p.day)} · {money(toCents(p.paid))} ·{" "}
                    {p.capital === null
                      ? l.review
                      : l.capital + " " + money(toCents(p.capital))}
                  </summary>
                  <p className="my-2 text-sm wrap-anywhere">
                    {p.note}
                    {p.capital !== null &&
                      " · " +
                        l.costs +
                        " " +
                        money(toCents(p.paid) - toCents(p.capital))}
                  </p>
                  <PaymentEditor
                    key={p.tx + String(p.capital)}
                    loan={loan}
                    payment={p}
                    before={p.before}
                    allowBalance={p.canReconcile}
                  />
                </details>
              ))}
            {remaining > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">
                  {l.link}
                </summary>
                <p className="my-2 text-sm text-muted-foreground">{l.hint}</p>
                {choices.length ? (
                  <ManualPayment loan={loan} choices={choices} />
                ) : (
                  <p>{l.empty}</p>
                )}
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
function ManualPayment({ loan, choices }: { loan: Loan; choices: Payment[] }) {
  const t = useT().loan,
    locale = useLocale();
  const [id, setId] = useState("");
  const selected = choices.find((c) => c.tx === id);
  return (
    <>
      <select
        className="mb-2 h-11 w-full rounded-lg border bg-card px-2 text-base"
        aria-label={t.choose}
        value={selected?.tx ?? ""}
        onChange={(e) => setId(e.target.value)}
      >
        <option value="">{t.choose}</option>
        {choices.map((c) => (
          <option key={c.tx} value={c.tx}>
            {c.day} · {formatMoney(toCents(c.paid), loan.currency, locale)} ·{" "}
            {c.note}
          </option>
        ))}
      </select>
      {selected && (
        <PaymentEditor key={selected.tx} loan={loan} payment={selected} />
      )}
    </>
  );
}
function PaymentEditor({
  loan,
  payment,
  before = 0,
  allowBalance = false,
}: {
  loan: Loan;
  payment: Payment;
  before?: number;
  allowBalance?: boolean;
}) {
  const t = useT(),
    l = t.loan;
  const [busy, start] = useTransition();
  const [balance, setBalance] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const paid = toCents(payment.paid);
  function submit(capital: number, remove = false) {
    setError(false);
    setSaved(false);
    if (capital < 0 || capital > paid) {
      setError(true);
      return;
    }
    start(async () => {
      try {
        if (
          await allocate({
            list: loan.list_id,
            currency: loan.currency,
            name: loan.name,
            id: payment.tx,
            paid,
            capital,
            remove,
          })
        ) {
          setSaved(true);
          return;
        }
      } catch {}
      setError(true);
    });
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = toCents(
          Number(new FormData(e.currentTarget).get("value")),
        );
        submit(balance ? before - value : value);
      }}
      onChange={() => {
        setSaved(false);
        setError(false);
      }}
    >
      {allowBalance && (
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={balance}
            onChange={(e) => setBalance(e.target.checked)}
          />
          {l.statement}
        </label>
      )}
      <label className="block">
        {balance ? l.balance : l.capital}
        <Input
          key={String(balance)}
          name="value"
          type="number"
          inputMode="decimal"
          step={currencyDecimals(loan.currency) === 0 ? 1 : 0.01}
          required
          min={balance ? Math.max(0, fromCents(before - paid)) : 0}
          max={fromCents(balance ? before : paid)}
          defaultValue={balance ? "" : (payment.capital ?? "")}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {t.pockets.save}
        </Button>
        {!payment.credit && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => submit(paid)}
          >
            {l.full}
          </Button>
        )}
        {payment.capital !== null && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => submit(0, true)}
          >
            {payment.automatic ? l.reset : l.unlink}
          </Button>
        )}
      </div>
      {error && <p role="alert">{l.error}</p>}
      {saved && <p role="status">{l.saved}</p>}
    </form>
  );
}
