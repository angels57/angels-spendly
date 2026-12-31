import type { TransactionFilters, TransactionRow } from "../data";
import type { Snapshot } from "./snapshot";
import { toISODate } from "../parser";
import { transactionInputSchema } from "../schemas";
import type { Operation, Scope } from "./model";
import { db, enqueue, pendingRows, type OutboxRow } from "./store";
import { drain } from "./sync";
import type { readSession } from "./session";

export type Session = NonNullable<Awaited<ReturnType<typeof readSession>>>;
export type Draft = { id: string } & (
  | Pick<Extract<Operation, { type: "tx" }>, "type" | "input" | "source">
  | Pick<Extract<Operation, { type: "loan" }>, "type" | "input">
);

export function activeOperations(rows: OutboxRow[]) {
  const rejected = new Set(
    rows.filter((r) => r.state === "review").map((r) => r.id),
  );
  return rows
    .filter((r) => !rejected.has(r.id) && !rejected.has(r.op.dependsOn ?? ""))
    .map((r) => r.op);
}

export async function submit(scope: Scope, op: Operation): Promise<"queued"> {
  if (
    op.type === "tx" &&
    (scope.currency !== op.input.currency ||
      !transactionInputSchema.safeParse(op.input).success)
  )
    throw new Error("invalid_transaction");
  await enqueue(scope, op);
  return "queued";
}

export async function saveDraft({ scope, hooks }: Session, draft: Draft) {
  const now = new Date();
  const op: Operation = {
    ...draft,
    scope,
    day: toISODate(now),
    createdAt: now.getTime(),
  };
  try {
    await db.transaction("rw", db.control, db.outbox, async () => {
      if (!(await hooks.guard())) throw new Error("session_changed");
      if (op.type === "loan" && op.input.loan) {
        const parent = (await pendingRows(scope)).find(
          (r) => r.id === op.input.loan,
        );
        if (parent?.state === "review") throw new Error("rejected_loan");
        if (parent) op.dependsOn = parent.id;
      }
      await submit(scope, op);
    });
  } catch {
    return false;
  }
  void drain(scope, hooks).catch(() => {});
  return true;
}

export async function discardRejected({ scope, hooks }: Session, id: string) {
  await db.transaction("rw", db.outbox, db.control, async () => {
    if (!(await hooks.guard())) return;
    const rows = await pendingRows(scope);
    if (
      rows.find((row) => row.id === id)?.state !== "review" ||
      rows.some((row) => row.op.dependsOn === id)
    )
      return;
    await db.outbox.delete([scope.userId, scope.listId, id]);
  });
}

export function pendingTransactions(
  rows: OutboxRow[],
  view: Snapshot,
  filters: TransactionFilters = {},
): TransactionRow[] {
  const { from, to, q, categoryId } = filters;
  return activeOperations(rows)
    .flatMap((op) => {
      if (op.type !== "tx" || view.acknowledgedIds.includes(op.id)) return [];
      const input = op.input;
      if (
        (from && input.date < from) ||
        (to && input.date >= to) ||
        (categoryId && (input.categoryId ?? "none") !== categoryId) ||
        (q && !input.note.toLowerCase().includes(q.toLowerCase()))
      )
        return [];
      return [
        {
          ...input,
          id: op.id,
          occurredOn: input.date,
          category:
            view.categories.find((c) => c.id === input.categoryId) ?? null,
          recurring: false,
          pending: true,
        },
      ];
    })
    .reverse();
}
