"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getActiveList } from "@/lib/data";
import { userNow } from "@/lib/today";
import { toISODate } from "@/lib/parser";
import { createClient } from "@/lib/supabase/server";
import type { Entry } from "@/lib/personal";
export async function recordPersonal(
  input: Entry,
  id: string,
  currency: string,
) {
  const list = await getActiveList();
  const today = toISODate(await userNow());
  const parsed = z
    .object({
      person: z.string().trim().min(1).max(80),
      borrowed: z.boolean(),
      cents: z.int().positive().max(999999999999),
      due: z.iso.date().optional(),
      loan: z.uuid().optional(),
    })
    .safeParse(input);
  if (!parsed.success || currency !== list.currency || !z.uuid().safeParse(id))
    return false;
  const e = parsed.data;
  if (e.due && (e.loan || e.due < today)) return false;
  const db = await createClient();
  const { error } = await db.rpc("personal_entry", {
    p_id: id,
    p_day: today,
    p_list: list.id,
    p_currency: currency,
    p_due: e.due,
    p_person: e.person,
    p_borrowed: e.borrowed,
    p_cents: e.cents,
    p_loan: e.loan,
  });
  refresh();
  return !error;
}

export async function changePersonalDue(id: string, due: string) {
  const list = await getActiveList();
  if (
    !z.uuid().safeParse(id) ||
    typeof due !== "string" ||
    (due && !z.iso.date().safeParse(due))
  )
    return false;
  const db = await createClient();
  const { data, error } = await db.rpc("personal_due", {
    p_list: list.id,
    p_currency: list.currency,
    p_loan: id,
    p_due: due || undefined,
  });
  refresh();
  return !error && data;
}
