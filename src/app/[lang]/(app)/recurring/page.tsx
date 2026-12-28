import { userNow } from "@/lib/today";
import { toISODate } from "@/lib/parser";
import { shift } from "@/lib/period-report";
import { createClient } from "@/lib/supabase/server";
import { Suspense } from "react";
import type { Metadata } from "next";

import { ManagerSkeleton } from "@/components/skeletons";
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
    <Suspense fallback={<ManagerSkeleton rows={3} />}>
      <Content {...props} />
    </Suspense>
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
  const [rules, categories, entries] = await Promise.all([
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
  ]);
  return (
    <RecurringManager
      back={to(settings ? "/settings" : "/transactions")}
      today={today}
      entries={entries.data}
      rules={rules}
      categories={categories}
      currency={list.currency}
    />
  );
}
