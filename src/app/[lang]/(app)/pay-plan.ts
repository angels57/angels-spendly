"use server";
import { refresh } from "next/cache";
import { getActiveList, getCategories } from "@/lib/data";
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
    const { error } = await db
      .from("pay_plans")
      .upsert({ ...parsed.data, list_id: listId, currency });
    if (error) return false;
  }
  refresh();
  return true;
}
