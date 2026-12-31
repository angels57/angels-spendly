"use client";
import { loanLabels } from "@/i18n/personal";
import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useLocale, useT } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { drain, retry } from "@/lib/offline/sync";
import { discardRejected } from "@/lib/offline/submit";
import { useLocalHome } from "./offline-context";

import { createPortal } from "react-dom";
import {
  CloudCheck,
  CloudOff,
  CloudUpload,
  CloudAlert,
  RefreshCw,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

const HeaderTarget = createContext<HTMLElement | null>(null);
const SetHeaderTarget = createContext<(el: HTMLElement | null) => void>(
  () => {},
);

export function SyncHeaderProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  return (
    <SetHeaderTarget.Provider value={setTarget}>
      <HeaderTarget.Provider value={target}>{children}</HeaderTarget.Provider>
    </SetHeaderTarget.Provider>
  );
}

export function SyncHeaderSlot() {
  const ref = useContext(SetHeaderTarget);
  return <span ref={ref} className="contents" />;
}

export function HeaderQueue() {
  const target = useContext(HeaderTarget);
  return target && createPortal(<OfflineQueue />, target);
}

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
  const attention =
    review ||
    view.stalePeriod ||
    view.staleMonth ||
    rows.some((row) => row.state === "auth");
  const Icon = busy
    ? RefreshCw
    : attention
      ? CloudAlert
      : !local.online
        ? CloudOff
        : rows.length
          ? CloudUpload
          : CloudCheck;
  const status = [
    t.offline.syncTitle,
    !local.online && t.offline.title,
    t.settings.devicePending(rows.length),
    review && t.offline.review,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Dialog>
      <DialogTrigger
        title={status}
        className="relative flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"
      >
        <Icon
          size={21}
          strokeWidth={1.8}
          aria-hidden
          className={
            busy
              ? "motion-safe:animate-spin"
              : attention
                ? "text-destructive"
                : rows.length
                  ? "text-primary"
                  : undefined
          }
        />
        <span className="sr-only">{status}</span>
        {rows.length > 0 && (
          <span
            aria-hidden
            className={
              "absolute top-0 right-0 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold " +
              (attention
                ? "bg-destructive text-white"
                : "bg-primary text-primary-foreground")
            }
          >
            {rows.length > 99 ? "99+" : rows.length}
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[80dvh] overflow-y-auto">
        <DialogTitle className="pr-8">{t.offline.syncTitle}</DialogTitle>
        {!local.online && <p>{t.offline.title}</p>}
        <p className="text-muted-foreground">
          {t.offline.updated} ·{" "}
          {new Date(view.fetchedAt).toLocaleString(locale)}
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
      </DialogContent>
    </Dialog>
  );
}
