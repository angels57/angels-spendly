"use client";
import { agenda } from "@/i18n/agenda";
import Link from "next/link";
import { planNav } from "@/i18n/plan-nav";
import { Bike, Landmark, Wallet, ChevronRight } from "lucide-react";
import { Overview, Suggestion } from "@/components/tracking";
import { tracking } from "@/i18n/tracking";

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
  const n = planNav[locale];
  const active = results.filter((r) => r.remaining > 0);
  const c = tracking[locale];
  const next = active
    .filter((x) => x.loan.next)
    .sort((a, b) => a.loan.next!.localeCompare(b.loan.next!))[0]?.loan;
  const review = results
    .flatMap((x) => x.rows)
    .filter((x) => x.capital === null)
    .sort((a, b) => a.day.localeCompare(b.day))[0];
  function openDetail(id: string) {
    const target = document.getElementById(id) as HTMLDetailsElement | null;
    if (!target) return;
    const parent = target.parentElement?.closest("details");
    if (parent) {
      parent.open = true;
    }
    target.open = true;
    target.scrollIntoView({ block: "center" });
    target.querySelector("summary")?.focus({ preventScroll: true });
  }
  return (
    <section className="v4 tracking text-sm">
      <Overview
        expense
        label={
          <>
            <Wallet size={18} />
            {n.total}
          </>
        }
        value={money(active.reduce((s, r) => s + r.remaining, 0))}
        note={
          <>
            {n.active} · {active.length}
            {review ? " · " + c.unverified : ""}
          </>
        }
        metric={next?.next ? l.next + " · " + date(next.next) : n.monthly}
        amount={money(
          next
            ? toCents(next.installment)
            : active.reduce((s, x) => s + toCents(x.loan.installment), 0),
        )}
      />
      <div className="v4-grid">
        <aside className="v4-side">
          {review ? (
            <Suggestion
              locale={locale}
              title={c.confirm + " " + review.credit}
              detail={money(toCents(review.paid)) + " · " + c.statement}
              action={l.review}
              target={() => openDetail("pay-" + review.tx)}
            />
          ) : next?.next ? (
            <Suggestion
              locale={locale}
              title={c.next}
              detail={
                next.name +
                " · " +
                date(next.next) +
                " · " +
                money(toCents(next.installment))
              }
              action={c.check}
              target={() => openDetail("loan-" + encodeURIComponent(next.name))}
            />
          ) : (
            <p>{l.note}</p>
          )}
          <div className="v4-full mt-5">
            <h2>{n.monthly}</h2>
            {active.map(({ loan }) => (
              <div className="plan-between border-b py-3" key={loan.name}>
                {loan.name}
                <b>{money(toCents(loan.installment))}</b>
              </div>
            ))}
          </div>
        </aside>
        <div className="account-detail space-y-3">
          <div className="plan-between">
            <h2>{n.myCredits}</h2>
            {active.length > 0 && (
              <details className="loan-picker">
                <summary className="cursor-pointer py-3 font-bold text-primary">
                  {l.link}
                </summary>
                {active.map(({ loan }) => (
                  <button
                    className="block min-h-11 w-full text-left font-semibold"
                    key={encodeURIComponent(loan.name)}
                    onClick={(e) => {
                      e.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      openDetail("link-" + encodeURIComponent(loan.name));
                    }}
                  >
                    {loan.name} ›
                  </button>
                ))}
              </details>
            )}
          </div>
          {results.map(({ loan, remaining, pending, charges, rows }) => {
            const initial = toCents(loan.principal);
            const choices = payments
              .filter((p) => !p.credit && p.day >= loan.tracking_from)
              .reverse();
            return (
              <article
                data-loan={loan.name}

                key={loan.name}
                className="plan-box space-y-2"
              >
                <details
                  id={"loan-" + encodeURIComponent(loan.name)}
                  className="loan-detail"
                >
                  <summary className="cursor-pointer list-none">
                    <span className="plan-line">
                      <i>
                        {/bici|bike/i.test(loan.name) ? (
                          <Bike size={20} />
                        ) : (
                          <Landmark size={20} />
                        )}
                      </i>
                      <span
                        role="heading"
                        aria-level={3}
                        className="text-base font-extrabold"
                      >
                        {loan.name}
                      </span>
                      <ChevronRight size={17} className="ml-auto" />
                    </span>
                    <span className="plan-between mt-2">
                      {n.balance}
                      <strong>{money(remaining)}</strong>
                    </span>
                    <small className="mt-1 block">
                      {remaining > 0 ? (
                        <>
                          {money(toCents(loan.installment))} {t.pay.monthly}
                          {loan.next && " · " + l.next + " " + date(loan.next)}
                        </>
                      ) : remaining < 0 ? (
                        l.over
                      ) : (
                        l.finished
                      )}
                    </small>
                    {!!pending && (
                      <span className="block text-primary">
                        {l.review} · {pending}
                      </span>
                    )}
                  </summary>
                  <progress
                    className="block h-2 w-full accent-primary"
                    aria-label={loan.name}
                    max={initial || 1}
                    value={Math.min(initial, initial - remaining)}
                  />
                  <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
                    <span>
                      {l.amortized} {money(initial - remaining)} /{" "}
                      {money(initial)}
                    </span>
                    <span>
                      {l.costs} {money(charges)}
                    </span>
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
                  {[true, false].map((unconfirmed) => {
                    const entries = rows
                      .filter((p) => (p.capital === null) === unconfirmed)
                      .reverse()
                      .map((p) => (
                        <details
                          id={"pay-" + p.tx}
                          key={p.tx}
                          className="rounded-xl bg-muted/50 p-2"
                        >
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
                      ));
                    return !entries.length ? null : unconfirmed ? (
                      <div key="pending">{entries}</div>
                    ) : (
                      <details key="history">
                        <summary className="cursor-pointer py-3 font-bold text-primary">
                          {n.history} · {entries.length}
                        </summary>
                        {entries}
                      </details>
                    );
                  })}
                  {remaining > 0 && (
                    <details id={"link-" + encodeURIComponent(loan.name)}>
                      <summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">
                        {l.link}
                      </summary>
                      <p className="my-2 text-sm text-muted-foreground">
                        {l.hint}
                      </p>
                      {choices.length ? (
                        <ManualPayment loan={loan} choices={choices} />
                      ) : (
                        <p>{l.empty}</p>
                      )}
                    </details>
                  )}
                </details>
              </article>
            );
          })}
          <details className="plan-history">
            <summary className="cursor-pointer py-3 font-bold">
              {n.history}
            </summary>
            {results
              .flatMap(({ loan, rows }) =>
                rows.map((p) => ({ ...p, name: loan.name })),
              )
              .sort((a, b) => b.day.localeCompare(a.day))
              .map((p) => (
                <button
                  key={p.tx}
                  className="plan-between min-h-12 w-full border-t text-left"
                  onClick={() => {
                    const target = document.getElementById("pay-" + p.tx);
                    if (target)
                      target
                        .closest("article")
                        ?.querySelector("details")
                        ?.setAttribute("open", "");
                    openDetail("pay-" + p.tx);
                  }}
                >
                  <span>
                    {p.name} · {date(p.day)}
                  </span>
                  <b>{money(toCents(p.paid))}</b>
                </button>
              ))}
            {!results.some((r) => r.rows.length) && <p>{n.noPayments}</p>}
          </details>
          <Link
            className="plan-between min-h-12 font-bold text-primary"
            href={"/" + locale + "/recurring"}
          >
            {agenda[locale].title}
            <ChevronRight size={16} />
          </Link>
          {(review || next) && (
            <p className="text-muted-foreground">{l.note}</p>
          )}
        </div>
      </div>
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
