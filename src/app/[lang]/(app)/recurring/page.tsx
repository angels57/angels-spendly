import { PageMotion } from "@/components/page-motion";
import { getPersonal } from "@/lib/personal-data";
import { userNow } from "@/lib/today";
import { toISODate } from "@/lib/parser";
import { shift } from "@/lib/period-report";
import { createClient } from "@/lib/supabase/server";
import { Suspense } from "react";
import type { Metadata } from "next";

import { PlanSkeleton } from "@/components/skeletons";
import { RecurringManager } from "@/components/recurring-manager";
import { getActiveList, getCategories, getRecurring } from "@/lib/data";
import { getDictionary, getLocalHref } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.recurring };
}

export default function RecurringPage(props: {
  searchParams: Promise<{ from?: string }>;
}) {
  return (
    <PageMotion>
      <Suspense fallback={<PlanSkeleton />}>
        <Content {...props} />
      </Suspense>
    </PageMotion>
  );
}
async function Content({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const settings = (await searchParams).from === "settings";
  const to = await getLocalHref();
  const today = toISODate(await userNow());
  const db = await createClient();
  const list = await getActiveList();
  const [rules, categories, entries, personal, credits] = await Promise.all([
    getRecurring(list.id),
    getCategories(list.id),
    db
      .from("transactions")
      .select(
        "id,amount,occurred_on,recurring_id,agenda_due,note,currency,source",
      )
      .eq("list_id", list.id)
      .eq("kind", "expense")
      .gte("occurred_on", shift(today, -366))
      .lte("occurred_on", today)
      .or("recurring_id.not.is.null,occurred_on.gte." + shift(today, -31))
      .order("occurred_on", { ascending: false })
      .throwOnError(),
    getPersonal(list.id, list.currency),
    db
      .from("credit_plans")
      .select("name,rule_id,installment,tracking_from")
      .eq("list_id", list.id)
      .eq("currency", list.currency)
      .throwOnError(),
  ]);
  return (
    <RecurringManager
      back={to(settings ? "/settings" : "/transactions")}
      today={today}
      debts={{ personal, credits: credits.data, href: to("/plan/credits") }}
      entries={entries.data}
      rules={rules}
      categories={categories}
      currency={list.currency}
    />
  );
}
