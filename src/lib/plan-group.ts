/** Where a category's spending counts in the plan. */
export const PLAN_GROUPS = [
  "needs",
  "wants",
  "obligations",
  "extra",
  "none",
] as const;
export type PlanGroup = (typeof PLAN_GROUPS)[number];

/** Same order as `summarize` in the report: both screens must agree. */
export function planGroup(
  id: string,
  reportGroup: string | null,
  wants: string[],
): PlanGroup {
  if (reportGroup === "obligations" || reportGroup === "extra")
    return reportGroup;
  if (wants.includes(id)) return "wants";
  return reportGroup === "needs" ? "needs" : "none";
}

/** "Wants" lives in the plan and the rest in the category: never in both. */
export function regroup(id: string, group: PlanGroup, wants: string[]) {
  const others = wants.filter((w) => w !== id);
  return {
    reportGroup: group === "wants" || group === "none" ? null : group,
    wants: group === "wants" ? [...others, id] : others,
  };
}
