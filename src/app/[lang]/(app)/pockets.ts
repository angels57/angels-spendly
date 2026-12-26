"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getActiveList } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { userNow } from "@/lib/today";
import { toISODate } from "@/lib/parser";
import { currencyDecimals } from "@/lib/money";

export async function updatePocket(
  listId: string,
  currency: string,
  input: unknown,
) {
  const list = await getActiveList();
  if (list.id !== listId || list.currency !== currency) return false;
  const unit = currencyDecimals(currency) === 0 ? 100 : 1;
  const cents = z.int().min(-999999999999).max(999999999999).multipleOf(unit);
  const base = z.object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(60),
    target: cents.positive().nullable(),
  });
  const parsed = z
    .discriminatedUnion("op", [
      base.extend({ op: z.literal("create"), opening: cents.nonnegative() }),
      base.extend({ op: z.literal("edit") }),
      z.object({
        op: z.literal("move"),
        id: z.uuid(),
        request: z.uuid(),
        amount: cents.refine((n) => n !== 0),
      }),
    ])
    .safeParse(input);
  if (!parsed.success) return false;
  const x = parsed.data,
    db = await createClient();
  if (x.op === "move") {
    const { data, error } = await db.rpc("move_pocket", {
      p_list: listId,
      p_currency: currency,
      p_id: x.id,
      p_amount: x.amount,
      p_request: x.request,
      p_day: toISODate(await userNow()),
    });
    if (error || !data) return false;
  } else {
    const props = { name: x.name, target: x.target };
    const query =
      x.op === "create"
        ? db.from("pockets").insert({
            ...props,
            id: x.id,
            opening: x.opening,
            list_id: listId,
            currency,
          })
        : db
            .from("pockets")
            .update(props)
            .eq("list_id", listId)
            .eq("currency", currency)
            .eq("id", x.id);
    const { error } = await query.select("id").single();
    if (error) return false;
  }
  refresh();
  return true;
}
