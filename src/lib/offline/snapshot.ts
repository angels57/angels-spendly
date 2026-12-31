import type { Category, SummaryRow } from "../data";
import { homeSummary } from "../home-summary";
import { cashFlow, type PersonalLoan } from "../personal";
import type { TransactionInput } from "../schemas";
import type { Operation, Scope } from "./model";
import { db, sameScope, pending } from "./store";

type PeriodTotals = { from: string; income: number; expenses: number };
export type HomeRows = {
  month?: PeriodTotals;
  pay?: PeriodTotals | null;
  spentThisMonth?: Record<string, number>;
  revision: number;
  opening: number;
  anchor: string | null;
  history: SummaryRow[];
  categories: Category[];
  recent: (TransactionInput & { id: string })[];
  pockets: { id: string; name: string; balanceCents: number }[];
  loans: PersonalLoan[];
  dues: { day: string; label: string; cents: number }[];
  period: { from: string; to: string; end: string } | null;
  receipts: Operation[];
};
export type Snapshot = Omit<HomeRows, "history"> &
  ReturnType<typeof homeSummary> & {
    scope: Scope;
    fetchedAt: number;
    verifiedAt?: number;
    asOf: string;
    acknowledgedIds: string[];
    checkedIds?: string[];
  };

export function makeSnapshot(
  scope: Scope,
  asOf: string,
  { history, ...rows }: HomeRows,
): Snapshot {
  const totals = homeSummary(history, scope.currency);
  totals.balanceCents +=
    rows.opening + cashFlow(rows.loans, asOf, rows.anchor ?? undefined);
  return {
    ...rows,
    ...totals,
    scope,
    asOf,
    fetchedAt: Math.floor(rows.revision / 1000),
    acknowledgedIds: rows.receipts.map((op) => op.id),
  };
}

export async function getSnapshot(
  scope: Scope,
  ids: string[],
  signal?: AbortSignal,
): Promise<Snapshot> {
  const response = await fetch("/api/offline/home", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope, ids }),
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw Object.assign(new Error("offline_home"), { status: response.status });
  const base: Snapshot = await response.json();
  if (
    !sameScope(base.scope, scope) ||
    !Number.isSafeInteger(base.revision) ||
    !Array.isArray(base.receipts)
  )
    throw new Error("invalid_snapshot");
  return { ...base, checkedIds: ids };
}

// PostgreSQL JSONB changes key order. Match accept()'s trimmed text before
// acknowledging a UUID, since a different operation can claim the same ID.
function normalized(op: Operation) {
  return JSON.stringify(op, (key, value) => {
    if ((key === "note" || key === "person") && typeof value === "string")
      return value.trim();
    return value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value;
  });
}

export function matchesReceipt(base: Snapshot, op: Operation) {
  const receipt = base.receipts.find((r) => r.id === op.id);
  return receipt !== undefined && normalized(receipt) === normalized(op);
}

export async function reconcile(
  base: Snapshot,
  guard?: () => Promise<boolean>,
): Promise<void> {
  const { scope } = base;
  const { userId, listId } = scope;
  if (!db.isOpen()) await db.open();
  await db.transaction("rw", db.snapshots, db.outbox, db.control, async () => {
    if (guard && !(await guard())) return;
    const current = (await db.snapshots.get([userId, listId]))?.value as
      Snapshot | undefined;
    if (current && current.revision >= base.revision) return;
    const checked = base.checkedIds && new Set(base.checkedIds);
    for (const op of await pending(scope)) {
      // Another tab may have queued AND committed a new operation while
      // this request was in flight. Retry with its ID before replacing cash.
      if (checked && !checked.has(op.id)) throw new Error("outbox_changed");
      if (matchesReceipt(base, op))
        await db.outbox.delete([userId, listId, op.id]);
    }
    await db.snapshots.put({ ...scope, value: base });
  });
}
