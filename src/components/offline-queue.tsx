"use client";
import { loanLabels } from "@/i18n/personal";
import { useTransition } from "react";
import { toast } from "sonner";
import { useLocale, useT } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { drain, retry } from "@/lib/offline/sync";
import { discardRejected } from "@/lib/offline/submit";
import { useLocalHome } from "./offline-context";

export function OfflineQueue() {
  const local = useLocalHome();
  const t = useT();
  const locale = useLocale();
  const loan = loanLabels[locale];
  const [busy, start] = useTransition();
  if (!local) return null;
  const { session, view, rows } = local;
  const { scope, hooks } = session;
  const run = (action: () => Promise<void>) =>
    start(async () => {
      try {
        await action();
      } catch {
        toast.error(t.settings.deviceError);
      }
    });
  const review = rows.some((row) => row.state === "review");
  return (
    <section className="rounded-2xl border bg-card p-4 text-sm">
      <p className="text-muted-foreground">
        {t.offline.updated} · {new Date(view.fetchedAt).toLocaleString(locale)}
      </p>
      {view.staleMonth && <p role="alert">{t.offline.staleMonth}</p>}
      {view.stalePeriod && <p role="alert">{t.offline.stale}</p>}
      <details>
        <summary className="cursor-pointer py-2 font-semibold">
          {t.settings.devicePending(rows.length)}{" "}
          {review && " · " + t.offline.review}
        </summary>
        {rows.map(({ id, state, op }) => (
          <div key={id} className="border-t py-2 wrap-anywhere">
            <p>
              {op.day} ·{" "}
              {op.type === "loan" ? (
                <>
                  {op.input.loan
                    ? op.input.borrowed
                      ? loan.repayment
                      : loan.collection
                    : op.input.borrowed
                      ? loan.borrowed
                      : loan.lent}{" "}
                  · {op.input.person} · {(op.input.loan ?? id).slice(-8)}
                </>
              ) : (
                <>
                  {op.input.kind === "income"
                    ? t.categories.income
                    : t.categories.expense}{" "}
                  · {op.input.note}
                </>
              )}{" "}
              ·{" "}
              {formatMoney(
                op.type === "loan" ? op.input.cents : op.input.amountCents,
                scope.currency,
                locale,
              )}
            </p>
            <p>{t.offline[state]}</p>
            {state !== "auth" && (
              <button
                className="min-h-10 pr-4 font-bold text-primary"
                disabled={busy}
                onClick={() => run(() => retry(scope, id, hooks))}
              >
                {t.offline.retry}
              </button>
            )}
            {state === "review" &&
              !rows.some((row) => row.op.dependsOn === id) && (
                <button
                  className="min-h-10 font-bold text-destructive"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(t.offline.confirm))
                      run(() => discardRejected(session, id));
                  }}
                >
                  {t.offline.discard}
                </button>
              )}
          </div>
        ))}
      </details>
      <button
        className="min-h-9 font-bold text-primary"
        disabled={busy}
        onClick={() => run(() => drain(scope, hooks))}
      >
        {t.offline.sync}
      </button>
    </section>
  );
}
