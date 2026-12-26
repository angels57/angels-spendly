"use server";
import { getActiveList, getCategories, getSummary } from "@/lib/data";
import { monthRange, parseMonthParam } from "@/lib/dates";
import { userNow } from "@/lib/today";
import { payPeriod } from "@/lib/pay-plan";

export async function loadPreview(
  listId: string,
  currency: string,
  first_day: number,
  second_day: number,
) {
  const list = await getActiveList();
  if (list.id !== listId || list.currency !== currency) return null;
  if (
    !Number.isInteger(first_day) ||
    !Number.isInteger(second_day) ||
    first_day < 1 ||
    first_day > 27 ||
    second_day <= first_day ||
    second_day > 31
  )
    throw new Error("Invalid dates");
  const now = await userNow();
  const period = payPeriod(now, { first_day, second_day });
  const [categories, rows, month] = await Promise.all([
    getCategories(list.id),
    getSummary(list.id, period),
    getSummary(list.id, monthRange(parseMonthParam(undefined, now))),
  ]);
  return {
    to: period.to,
    rows,
    month,
    options: categories
      .filter((c) => c.kind === "expense")
      .map(({ id, name, emoji, budgetCents }) => ({
        id,
        name,
        emoji,
        budgetCents,
      })),
  };
}
