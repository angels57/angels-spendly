"use server";
import { refresh } from "next/cache";
import { getActiveList, getCurrentUser } from "./data";
import { userNow } from "./today";
import { toISODate } from "./parser";
import { createClient } from "./supabase/server";
import { z } from "zod";

export async function confirmCash(input: unknown) {
  const value = z.int().min(0).max(999999999999);
  const parsed = z
    .object({
      daviplata: value,
      nequi: value,
      cash: value,
      list_id: z.uuid(),
      currency: z.string(),
      today: z.iso.date(),
    })
    .safeParse(input);
  if (!parsed.success) return false;
  const [list, user, now, db] = await Promise.all([
    getActiveList(),
    getCurrentUser(),
    userNow(),
    createClient(),
  ]);
  const { today, ...amounts } = parsed.data;
  if (
    today !== toISODate(now) ||
    list.id !== amounts.list_id ||
    list.currency !== amounts.currency
  )
    return false;
  const { data, error } = await db.rpc("home_flow", {
    p_list: list.id,
    p_currency: list.currency,
    p_from: today,
    p_today: today,
  });
  if (error || data == null) return false;
  const result = await db
    .from("cash_checks")
    .upsert({
      ...amounts,
      user_id: user.id,
      confirmed_on: today,
      baseline: data,
    });
  if (result.error) return false;
  refresh();
  return true;
}
