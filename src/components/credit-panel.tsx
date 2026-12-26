import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/i18n/server";
import type { Payment } from "@/lib/credits";
import { CreditTracker } from "./credit-tracker";

export async function CreditPanel({
  listId,
  currency,
  today,
}: {
  listId: string;
  currency: string;
  today: string;
}) {
  const db = await createClient();
  const errorMessage = <p role="alert">{(await getDictionary()).loan.error}</p>;
  const plans = await db
    .from("credit_plans")
    .select("*")
    .eq("list_id", listId)
    .eq("currency", currency)
    .order("name");
  if (plans.error) return errorMessage;
  if (!plans.data.length) return null;
  const ids = plans.data.flatMap((p) => (p.rule_id ? [p.rule_id] : []));
  const rules = ids.length
    ? await db
        .from("recurring_transactions")
        .select("id,next_run,end_date")
        .eq("list_id", listId)
        .eq("currency", currency)
        .in("id", ids)
    : { data: [], error: null };
  if (rules.error) return errorMessage;
  const loans = plans.data.map((p) => {
    const rule = rules.data.find((r) => r.id === p.rule_id);
    return {
      ...p,
      next:
        rule && (!rule.end_date || rule.end_date >= rule.next_run)
          ? rule.next_run
          : null,
    };
  });
  const payments: Payment[] = [];
  for (;;) {
    const { data, error } = await db
      .rpc("credit_activity", {
        p_list: listId,
        p_currency: currency,
        p_today: today,
      })
      .order("day")
      .order("tx")
      .range(payments.length, payments.length + 499);
    if (error) return errorMessage;
    payments.push(...data);
    if (data.length < 500) break;
  }
  return <CreditTracker loans={loans} payments={payments} />;
}
