import { PageMotion } from "@/components/page-motion";
import { PlanSkeleton } from "@/components/skeletons";
import { Suspense } from "react";

import { PayPanel } from "@/components/pay-panel";

import { getActiveList, getCategories, getSummary } from "@/lib/data";
import { monthRange, parseMonthParam } from "@/lib/dates";
import { userNow } from "@/lib/today";

export function PlanPage({
  screen = "hub",
}: {
  screen?: "hub" | "budget" | "credits" | "savings";
}) {
  return (
    <PageMotion>
      <Suspense fallback={<PlanSkeleton card={screen !== "savings"} />}>
        <PlanContent screen={screen} />
      </Suspense>
    </PageMotion>
  );
}

async function PlanContent({
  screen,
}: {
  screen: "hub" | "budget" | "credits" | "savings";
}) {
  const [list, now] = await Promise.all([getActiveList(), userNow()]);
  const [categories, month] = await Promise.all([
    screen === "credits" ? [] : getCategories(list.id),
    screen === "budget"
      ? getSummary(list.id, monthRange(parseMonthParam(undefined, now)))
      : [],
  ]);
  return (
    <PayPanel
      screen={screen}
      listId={list.id}
      currency={list.currency}
      now={now}
      categories={categories}
      month={month}
    />
  );
}
