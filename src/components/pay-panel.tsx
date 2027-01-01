import { GO, BACK } from "@/components/page-motion";
import { loanLabels } from "@/i18n/personal";
import { getPersonal } from "@/lib/personal-data";
import { commitments } from "@/lib/personal";
import { tracking } from "@/i18n/tracking";
import { planNav } from "@/i18n/plan-nav";
import { guide } from "@/i18n/guide";
import { Meter, PlanCard } from "./plan-card";
import { savingsStatus } from "@/lib/pockets";
import { currentTasks, taskProgress } from "@/lib/task-data";
import { shift } from "@/lib/period-report";
import {
  ChartPie,
  CreditCard,
  PiggyBank,
  ListChecks,
  ChartNoAxesCombined,
  SlidersHorizontal,
  ArrowLeft,
} from "lucide-react";
import { PlanOverview } from "./plan-overview";
import {
  getPayPlan,
  getSummary,
  type SummaryRow,
  type Category,
} from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import {
  afterCommitments,
  available,
  payPeriod,
  planSchema,
} from "@/lib/pay-plan";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";
import { fromISODate, dateLocale } from "@/lib/dates";
import { CreditPanel } from "./credit-panel";
import { PersonalLoans } from "./personal-loans";
import { formatMoney } from "@/lib/money";
import { Pockets } from "./pockets";
import { margin } from "@/lib/pay-plan";
import { toISODate } from "@/lib/parser";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export async function PayPanel({
  listId,
  currency,
  now,
  categories,
  month,
  compact = false,
  screen = "hub",
}: {
  listId: string;
  currency: string;
  now: Date;
  categories: Category[];
  month: SummaryRow[];
  compact?: boolean;
  screen?: "hub" | "budget" | "credits" | "savings";
}) {
  const { data: plan, error } =
    screen === "credits"
      ? { data: null, error: null }
      : await getPayPlan(listId, currency);
  const to = await getLocalHref();
  const dict = await getDictionary();
  const { pay: t, pockets, planDesign: d } = dict;
  const locale = await getLocale();
  if (error)
    return (
      <div role="alert">
        {t.loadError}{" "}
        <a
          className="inline-flex min-h-11 items-center text-primary"
          href={to(
            compact || screen === "budget"
              ? "/plan/budget"
              : screen === "hub"
                ? "/plan"
                : "/plan/" + screen,
          )}
        >
          {d.retry}
        </a>
      </div>
    );
  if (compact && !plan) return null;
  const options = categories
    .filter((c) => c.kind === "expense")
    .map(({ id, name, emoji }) => ({ id, name, emoji }));
  const valid =
    plan &&
    planSchema.safeParse(plan).success &&
    plan.categories.every((id) => options.some((c) => c.id === id));
  const period = valid ? payPeriod(now, plan) : null;
  const today = toISODate(now);
  const rows =
    period && (compact || screen === "budget" || screen === "hub")
      ? await getSummary(listId, { from: period.from, to: shift(today, 1) })
      : [];
  const loans = period ? await getPersonal(listId, currency) : [];
  const current = period ? commitments(loans ?? [], period) : null;
  const next =
    period && plan
      ? commitments(loans ?? [], payPeriod(fromISODate(period.to), plan))
      : null;
  const upcoming = next && current ? next.due - current.due : 0;
  const result =
    period && plan
      ? afterCommitments(
          plan,
          available(plan, categories, rows, month),
          current?.total ?? 0,
        )
      : null;
  const date = (iso: string) =>
    fromISODate(iso).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const money = (n: number) => formatMoney(n, currency, locale);
  const lt = loanLabels[locale];
  const loanSummary = !loans ? (
    <p role="alert">{t.loadError}</p>
  ) : current && plan && (current.total > 0 || upcoming > 0) ? (
    <section className="rounded-2xl border bg-card p-4 text-sm">
      <h2 className="font-bold">{lt.personalLoans}</h2>
      <p>
        {lt.thisPeriod} · {money(current.paid)} {lt.paid} · {money(current.due)}{" "}
        {lt.due}
      </p>
      <p>
        {lt.bufferAfterLoans} · {money(margin(plan) - current.total)}
      </p>
      {upcoming > 0 && (
        <p>
          {lt.nextPeriod} · {money(upcoming)} {lt.dueLabel} · {lt.buffer}{" "}
          {money(margin(plan) - upcoming)}
        </p>
      )}
    </section>
  ) : null;
  const percent =
    result && plan && plan.wants
      ? Math.round((result.spent * 100) / plan.wants)
      : null;
  const reason =
    result?.cap === "categories"
      ? d.cap
      : result?.cap === "monthly"
        ? d.monthly
        : null;
  if (compact) {
    if (!result || !period)
      return (
        <Link
          transitionTypes={GO}
          href={to("/plan/budget")}
          className="flex min-h-11 items-center font-semibold text-primary"
        >
          {t.invalid}
        </Link>
      );
    return (
      <Link
        transitionTypes={GO}
        href={to("/plan/budget")}
        className="block space-y-2 border-b px-1 pb-4 text-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
          <span>{result.remaining < 0 ? d.over : t.left}</span>
          <strong
            className={
              "flex items-center gap-1 text-xl " +
              (result.remaining < 0 ? "text-destructive" : "")
            }
          >
            {result.remaining < 0 ? "+" : ""}
            {money(Math.abs(result.remaining))}
            <ChevronRight className="size-4" aria-hidden />
          </strong>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-primary/10">
          <div
            className="bar-fill h-full rounded-full bg-primary"
            style={{
              ["--p" as string]: Math.min(
                100,
                percent ?? (result.spent ? 100 : 0),
              ),
            }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-muted-foreground">
          <span>
            {percent === null
              ? t.spent + " " + money(result.spent)
              : d.used(percent)}
          </span>
          <span>
            {t.next} · {date(period.to)}
          </span>
        </div>
        {reason && <p>{reason}</p>}
      </Link>
    );
  }

  const n = planNav[locale];
  const heading = (key: "budget" | "credits" | "savings") => {
    const Icon = { budget: ChartPie, credits: CreditCard, savings: PiggyBank }[
      key
    ];
    return (
      <div className="plan-heading">
        <Link transitionTypes={BACK} href={to("/plan")}>
          <ArrowLeft size={19} />
          <span className="max-[700px]:sr-only">{tracking[locale].back}</span>
        </Link>
        <div className="flex-1">
          <h1>{n[key]}</h1>
          {period && (
            <small>
              {date(period.from)} – {date(period.end)} · {dict.report.through}{" "}
              {date(today)}
            </small>
          )}
        </div>
        <Icon size={22} />
      </div>
    );
  };
  const setup = (
    <section className="plan-box space-y-3">
      <h2>{t.title}</h2>
      <p>{plan ? t.invalid : n.setup}</p>
      <Link
        className="block rounded-xl bg-primary p-3 text-center font-bold text-primary-foreground"
        href={to("/plan/edit")}
      >
        {plan ? t.edit : t.setup}
      </Link>
    </section>
  );
  const frame = (children: React.ReactNode) => (
    <div className={"plan-page plan-" + screen}>{children}</div>
  );
  if (screen === "credits")
    return frame(
      <>
        {heading(screen)}
        <CreditPanel listId={listId} currency={currency} today={today} />
        <PersonalLoans
          loans={await getPersonal(listId, currency)}
          currency={currency}
          today={today}
        />
      </>,
    );
  const spent = rows.reduce(
    (s, r) =>
      r.kind === "expense" && r.currency === currency ? s + r.amountCents : s,
    0,
  );
  const budget = valid
    ? plan.needs + plan.wants + plan.obligations + plan.extra
    : 0;
  if (screen === "budget")
    return frame(
      <>
        {heading(screen)}
        {loanSummary}
        {result && plan && period ? (
          <PlanOverview
            {...{ plan, period, result, reason, today, spent, budget }}
          />
        ) : (
          setup
        )}
      </>,
    );
  const db = await createClient();
  const [debtPockets, summary] = await Promise.all([
    db
      .from("pockets")
      .select("id")
      .eq("list_id", listId)
      .eq("currency", currency)
      .eq("for_debt", true),
    db.rpc("pocket_summary", {
      p_list: listId,
      p_currency: currency,
      p_from: period?.from ?? today,
      p_to: period?.to ?? today,
    }),
  ]);

  const items =
    summary.data?.map((p) => ({
      ...p,
      debt: debtPockets.data?.some((d) => d.id === p.id),
    })) ?? [];
  const failed = summary.error || debtPockets.error;
  const allocation = valid
    ? {
        planned: plan.savings,
        extra: plan.extra,
        buffer: result?.buffer ?? margin(plan),
      }
    : null;
  if (screen === "savings")
    return frame(
      <>
        {heading(screen)}
        {failed ? (
          <p role="alert">{pockets.loadError}</p>
        ) : (
          <Pockets
            key={listId + currency}
            {...{ listId, currency, items, allocation }}
          />
        )}
      </>,
    );
  const status = savingsStatus(
    items,
    allocation?.planned ?? 0,
    allocation?.buffer ?? 0,
  );
  const active = valid ? await currentTasks() : null;
  const progress = active ? await taskProgress(active) : null;
  const done = active?.tasks.filter(({ id }) => {
    const e = progress?.evidence[id];
    return progress?.checked.includes(id) || (e && e.value >= e.target);
  }).length;
  return frame(
    <>
      <div className="plan-between">
        <h1>{dict.planView.title}</h1>
        {period && (
          <small>
            {date(period.from)} – {date(period.end)}
          </small>
        )}
      </div>
      {loanSummary}
      <div className="plan-choices">
        {valid ? (
          <PlanCard type="budget" href={to("/plan/budget")} title={n.budget}>
            <div className="plan-between">
              {n.spent}
              <b>
                {budget ? d.used(Math.round((100 * spent) / budget)) : n.na}
              </b>
            </div>
            <Meter value={spent} target={budget} />
            <small>
              {money(spent)} {n.of} {money(budget)}
            </small>
          </PlanCard>
        ) : (
          setup
        )}
        <CreditPanel
          compact
          listId={listId}
          currency={currency}
          today={today}
        />
        <PlanCard type="savings" href={to("/plan/savings")} title={n.savings}>
          {failed ? (
            <p role="alert">{pockets.loadError}</p>
          ) : allocation?.planned ? (
            <>
              <div className="plan-between">
                {n.net}
                <b>
                  {Math.round((100 * status.net) / allocation.planned)} %{" "}
                  {n.saved}
                </b>
              </div>
              <Meter value={status.net} target={allocation.planned} />
              <small>
                {money(status.net)} {n.of} {money(allocation.planned)}
              </small>
            </>
          ) : (
            <div className="plan-between">
              {n.stock}
              <b>{money(status.balance)}</b>
            </div>
          )}
        </PlanCard>
      </div>
      <div className="plan-links">
        <Link transitionTypes={GO} href={to("/plan/tasks")}>
          <ListChecks />
          {guide[locale].tasks}
          <b>{progress && done + " " + n.of + " " + active?.tasks.length}</b>
          <ChevronRight />
        </Link>
        {valid && (
          <Link transitionTypes={GO} href={to("/plan/report")}>
            <ChartNoAxesCombined />
            {dict.report.link}
            <ChevronRight />
          </Link>
        )}
        {valid && (
          <details>
            <summary>
              <SlidersHorizontal />
              {n.settings}
              <ChevronRight />
            </summary>
            <Link
              transitionTypes={GO}
              href={to("/transactions?view=categories")}
            >
              {n.caps}
              <ChevronRight />
            </Link>
            <Link transitionTypes={GO} href={to("/settings#notifications")}>
              {dict.notifications.title}
              <ChevronRight />
            </Link>
          </details>
        )}
      </div>
    </>,
  );
}
