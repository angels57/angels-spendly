"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getActiveList } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fromCents, currencyDecimals } from "@/lib/money";

export async function allocate(input: unknown) {
  const list = await getActiveList();
  const unit = currencyDecimals(list.currency) === 0 ? 100 : 1;
  const cents = z.int().min(0).max(999999999999).multipleOf(unit);
  const parsed = z
    .object({
      list: z.literal(list.id),
      currency: z.literal(list.currency),
      name: z.string().max(60),
      id: z.uuid(),
      paid: cents.positive(),
      capital: cents,
      remove: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return false;
  const p = parsed.data;
  const db = await createClient();
  const { data, error } = await db.rpc("assign_credit", {
    p_list: list.id,
    p_currency: list.currency,
    p_credit: p.name,
    p_tx: p.id,
    p_paid: fromCents(p.paid),
    p_capital: fromCents(p.capital),
    p_remove: p.remove,
  });
  if (error || !data) return false;
  refresh();
  return true;
}
