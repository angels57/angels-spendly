import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { PayPanel } from "@/components/pay-panel";
import { getDictionary, getLocalHref } from "@/i18n/server";
import { getActiveList, getCategories, getSummary } from "@/lib/data";
import { monthRange, parseMonthParam } from "@/lib/dates";
import { userNow } from "@/lib/today";

export default function PlanPage() {
  return (
    <Suspense>
      <PlanContent />
    </Suspense>
  );
}

async function PlanContent() {
  const [list, now, t, to] = await Promise.all([
    getActiveList(),
    userNow(),
    getDictionary(),
    getLocalHref(),
  ]);
  const [categories, month] = await Promise.all([
    getCategories(list.id),
    getSummary(list.id, monthRange(parseMonthParam(undefined, now))),
  ]);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t.planDesign.title}</h1>
        <Link
          href={to("/plan/report")}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary"
        >
          {t.report.link}
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <PayPanel
        listId={list.id}
        currency={list.currency}
        now={now}
        categories={categories}
        month={month}
      />
      <div className="divide-y rounded-2xl border bg-card px-4">
        {[
          [to("/categories"), t.budgets.title],
          [to("/settings") + "#notifications", t.notifications.title],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-14 items-center justify-between font-semibold"
          >
            {label}
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        ))}
      </div>
    </>
  );
}
