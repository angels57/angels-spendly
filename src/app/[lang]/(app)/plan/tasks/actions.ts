"use server";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { currentTasks } from "@/lib/task-data";
import { z } from "zod";
export async function checkTask(input: unknown) {
  const parsed = z
    .object({
      user_id: z.uuid(),
      list_id: z.uuid(),
      currency: z.string(),
      period_start: z.iso.date(),
      task: z.string(),
      checked: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return false;
  const active = await currentTasks();
  const { checked, task, ...scope } = parsed.data;
  if (
    !active ||
    Object.entries(active.scope).some(
      ([k, v]) => v !== scope[k as keyof typeof scope],
    ) ||
    !active.tasks.some((t) => t.id === task)
  ) {
    refresh();
    return false;
  }
  const db = await createClient();
  const row = { ...active.scope, task };
  const { error } = checked
    ? await db.from("pay_tasks").insert(row)
    : await db.from("pay_tasks").delete().match(row);
  if (error && !(checked && error.code === "23505")) return false;
  refresh();
  return true;
}
