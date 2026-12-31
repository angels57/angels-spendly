import { shift } from "./period-report";
import type { RecurringRow } from "./data";
export function monthStart(iso: string, offset = 0) {
  const d = new Date(iso.slice(0, 7) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
}
/** `paid`: cuotas ya cubiertas, posibles después de nextRun si se borró un pago anterior. */
export function schedule(
  r: RecurringRow,
  end: string,
  paid: ReadonlySet<string> = new Set(),
) {
  const dates: string[] = [];
  if (!r.nextRun || r.kind !== "expense") return dates;
  let day = r.nextRun;
  while (day < end && (!r.endDate || day <= r.endDate)) {
    if (!paid.has(day)) dates.push(day);
    if (r.frequency === "weekly") {
      day = shift(day, 7);
      continue;
    }
    const semi = r.frequency === "semimonthly";
    const second = semi && Number(day.slice(-2)) === r.firstDay;
    const start = monthStart(
      day,
      second ? 0 : r.frequency === "yearly" ? 12 : 1,
    );
    const target = semi
      ? second
        ? r.secondDay
        : r.firstDay
      : Number(r.startDate.slice(-2));
    const last = Number(shift(monthStart(start, 1), -1).slice(-2));
    const next = shift(start, Math.min(target || last, last) - 1);
    if (next <= day) break;
    day = next;
  }
  return dates;
}
export function weekAhead<T extends { day: string }>(
  items: T[],
  today: string,
) {
  return items.filter((x) => x.day >= today && x.day < shift(today, 7));
}
export function urgent(
  dues: { day: string; cents: number; label: string }[],
  today: string,
) {
  const day = dues.find((d) => d.day <= shift(today, 1))?.day;
  return day ? dueOn(dues, day) : null;
}
export function dueOn(
  dues: { day: string; cents: number; label: string }[],
  day: string,
) {
  const rows = dues.filter((d) => d.day === day);
  return {
    day,
    cents: rows.reduce((s, d) => s + d.cents, 0),
    names: rows.map((d) => d.label).join(" · "),
  };
}
