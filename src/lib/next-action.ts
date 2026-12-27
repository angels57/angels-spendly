import type { Task } from "./pay-tasks";
import { shift } from "./period-report";
export type Due = { day: string; label: string; cents: number };
export function nextAction(
  today: string,
  payday: string,
  dues: Due[],
  pending: Task["id"][],
  savings: number,
) {
  const soon = shift(today, 1);
  const due = dues
    .filter((d) => d.day <= soon && d.cents > 0)
    .sort((a, b) => a.day.localeCompare(b.day))[0];
  if (due) return { type: "due", due } as const;
  if (payday <= soon && pending.includes("report"))
    return { type: "report" } as const;
  if (pending.includes("income"))
    return { type: "task", id: "income" } as const;
  if (savings > 0 && pending.includes("savings"))
    return { type: "save", savings } as const;
  const id =
    pending.find((id) => id !== "report" && id !== "surplus") ?? pending[0];
  return id ? ({ type: "task", id } as const) : ({ type: "done" } as const);
}
