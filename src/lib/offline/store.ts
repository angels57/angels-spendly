import Dexie, { type Table } from "dexie";
import type { Scope, Operation } from "./model";

export type OutboxRow = {
  userId: string;
  listId: string;
  id: string;
  op: Operation;
  state: "pending" | "auth" | "review" | "accepted";
  attempts: number;
  nextAt: number;
  leaseUntil: number;
  leaseOwner?: string;
};

export const db = new Dexie("monai-offline") as Dexie & {
  outbox: Table<OutboxRow, [string, string, string]>;
  snapshots: Table<Scope & { value: unknown }, [string, string]>;
  control: Table<{ key: string; value: unknown }, string>;
};

db.version(1).stores({
  outbox: "[userId+listId+id], [userId+listId], userId",
  snapshots: "[userId+listId], userId",
  control: "key",
});

export function sameScope(a: Scope, b: Scope) {
  return (
    a.userId === b.userId && a.listId === b.listId && a.currency === b.currency
  );
}

// Compare the wire payload independently of object property insertion order.
function canonical(op: Operation) {
  return JSON.stringify(op, (_, v) =>
    v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  );
}

export async function enqueue(
  scope: Scope,
  operation: Operation,
): Promise<void> {
  const op = structuredClone(operation);
  if (!sameScope(scope, op.scope)) throw new Error("scope_mismatch");
  const { userId, listId } = op.scope;
  const { id } = op;
  if (!db.isOpen()) await db.open();
  await db.transaction("rw", db.outbox, async () => {
    const existing = await db.outbox.get([userId, listId, id]);
    if (existing) {
      if (canonical(existing.op) !== canonical(op))
        throw new Error("operation_conflict");
      return;
    }
    await db.outbox.add({
      userId,
      listId,
      id,
      op,
      state: "pending",
      attempts: 0,
      nextAt: 0,
      leaseUntil: 0,
    });
  });
}

export async function pendingRows(scope: Scope): Promise<OutboxRow[]> {
  if (!db.isOpen()) await db.open();
  const rows = await db.outbox
    .where("[userId+listId]")
    .equals([scope.userId, scope.listId])
    .toArray();
  return rows
    .filter((row) => sameScope(row.op.scope, scope))
    .sort((a, b) => a.op.createdAt - b.op.createdAt);
}

export async function pending(scope: Scope): Promise<Operation[]> {
  return (await pendingRows(scope)).map((row) => row.op);
}
