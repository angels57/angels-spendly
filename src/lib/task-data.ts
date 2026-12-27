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
