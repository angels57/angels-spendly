"use server";
import { refresh } from "next/cache";
import { getActiveList, getCategories, getPayPlan } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { planSchema } from "@/lib/pay-plan";

export async function savePlan(
  listId: string,
  currency: string,
  input: unknown,
) {
  const list = await getActiveList();
  if (list.id !== listId || list.currency !== currency) return "changed";
  const db = await createClient();
  if (input === null) {
    const { data, error } = await db
      .from("pay_plans")
      .delete()
      .eq("list_id", listId)
      .eq("currency", currency)
      .select("list_id")
      .single();
    if (error || !data) return false;
  } else {
    const parsed = planSchema.safeParse(input);
    if (!parsed.success) return false;
    const allowed = new Set(
      (await getCategories(listId))
        .filter((c) => c.kind === "expense")
        .map((c) => c.id),
    );
    if (!parsed.data.categories.every((id) => allowed.has(id)))
      return "categories";
    const before = await getPayPlan(listId, currency);
    if (before.error) return false;
    const { error } = await db
      .from("pay_plans")
      .upsert({ ...parsed.data, list_id: listId, currency });
    if (error) return false;
    // A category just chosen as "wants" leaves the group it had.
    const added = parsed.data.categories.filter(
      (id) => !before.data?.categories.includes(id),
    );
    if (added.length) {
      const moved = await db
        .from("categories")
        .update({ report_group: null })
        .eq("list_id", listId)
        .in("id", added)
        .not("report_group", "is", null);
      if (moved.error) return false;
    }
  }
  refresh();
  return true;
}
