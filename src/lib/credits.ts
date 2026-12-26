import type { Database, Tables } from "./supabase/database.types";
import { toCents } from "./money";
export type Payment =
  Database["public"]["Functions"]["credit_activity"]["Returns"][number];
export type Loan = Tables<"credit_plans"> & { next: string | null };
export function amortize(principal: number, payments: Payment[]) {
  let remaining = toCents(principal),
    pending = 0,
    charges = 0;
  const rows = payments.map((p) => {
    const before = remaining,
      paid = toCents(p.paid);
    const capital = p.capital === null ? null : toCents(p.capital);
    const canReconcile = pending === 0;
    if (capital === null) pending++;
    else {
      remaining -= capital;
      charges += paid - capital;
    }
    return { ...p, before, canReconcile, after: remaining };
  });
  return { remaining, charges, pending, rows };
}
