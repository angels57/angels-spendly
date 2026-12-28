import { toISODate } from "./parser";
import "server-only";
import { getActiveList, getCurrentUser, getPayPlan } from "./data";
import { userNow } from "./today";
import { payPeriod, planSchema } from "./pay-plan";
import { payTasks } from "./pay-tasks";

export async function currentTasks() {
  const [list, user, now] = await Promise.all([
    getActiveList(),
    getCurrentUser(),
    userNow(),
  ]);
  const { data: plan, error } = await getPayPlan(list.id, list.currency);
  if (error) throw error;
  if (!plan || !planSchema.safeParse(plan).success) return null;
  const period = payPeriod(now, plan);
  return {
    scope: {
      user_id: user.id,
      list_id: list.id,
      currency: list.currency,
      period_start: period.from,
    },
    today: toISODate(now),
    period,
    tasks: payTasks(plan),
  };
}

import { shift, activitySchema } from "@/lib/period-report";
import { taskEvidence } from "@/lib/pay-tasks";
import { createClient } from "@/lib/supabase/server";
export async function taskProgress(
  active: NonNullable<Awaited<ReturnType<typeof currentTasks>>>,
) {
  const db = await createClient();
  const args = {
    p_list: active.scope.list_id,
    p_currency: active.scope.currency,
  };
  const [manual, report, credits] = await Promise.all([
    db.from("pay_tasks").select("task").match(active.scope),
    db.rpc("period_activity", {
      ...args,
      p_from: active.period.from,
      p_to: shift(active.today, 1),
    }),
    db
      .rpc(
        "credit_activity",
        { ...args, p_today: active.today },
        { count: "exact" },
      )
      .gte("day", active.period.from)
      .not("credit", "is", null)
      .select("credit,capital"),
  ]);
  const { data, error } = manual;
  const activity = activitySchema.safeParse(report.data);
  if (
    error ||
    report.error ||
    !activity.success ||
    credits.error ||
    credits.count !== credits.data.length
  )
    return null;
  const missing = activity.data.rows
    .filter((r) => !r.category_id)
    .reduce((s, r) => s + r.entries, 0);
  const evidence = taskEvidence(active.tasks, activity.data, credits.data);
  if (activity.data.rows.length)
    evidence.records = { value: missing ? 0 : 1, target: 1 };
  return {
    missing,
    unclassifiedIncome: activity.data.rows.some(
      (row) => row.kind === "income" && !row.category_id && row.cents > 0,
    ),
    checked: data.map((row) => row.task),
    evidence,
  };
}
