import type { Scope, Operation } from "./model";
import { db, pendingRows, pending, type OutboxRow } from "./store";
import { getSnapshot, reconcile } from "./snapshot";

export type SyncHooks = {
  guard?: () => Promise<boolean>;
  onAuth?: (status: 401 | 403) => Promise<void>;
  /** El servidor confirmó esta operación. Solo recibe su identificador. */
  onSynced?: (id: string) => void;
};

function defer(row: OutboxRow) {
  const seconds = [2, 5, 15, 30, 60][Math.min(row.attempts++, 4)];
  row.nextAt = Date.now() + seconds * 1000;
}

function readyParent(rows: OutboxRow[], row: OutboxRow) {
  const parent = rows.find((p) => p.id === row.op.dependsOn);
  return !parent || parent.state === "accepted";
}

// Read inside liveQuery so another tab taking or dropping a lease reschedules us.
export async function nextWake(scope: Scope) {
  const rows = await pendingRows(scope);
  if (rows.some((r) => r.state === "auth")) return Infinity;
  let wake = Infinity;
  for (const row of rows) {
    if (
      row.state === "accepted" ||
      (row.state === "pending" && readyParent(rows, row))
    )
      wake = Math.min(wake, Math.max(row.nextAt, row.leaseUntil));
  }
  return wake;
}

async function edit<T>(
  scope: Scope,
  hooks: SyncHooks,
  fn: (rows: OutboxRow[]) => Promise<T>,
) {
  if (!db.isOpen()) await db.open();
  return db.transaction("rw", db.outbox, db.control, async () => {
    if (hooks.guard && !(await hooks.guard())) return;
    return fn(await pendingRows(scope));
  });
}

async function claim(
  scope: Scope,
  hooks: SyncHooks,
  attempted: ReadonlySet<string>,
) {
  return edit(scope, hooks, async (rows) => {
    if (rows.some((r) => r.state === "auth")) return;
    const now = Date.now();
    const row = rows.find(
      (r) =>
        r.state === "pending" &&
        !attempted.has(r.id) &&
        r.leaseUntil <= now &&
        r.nextAt <= now &&
        readyParent(rows, r),
    );
    if (!row) return;
    row.leaseOwner = crypto.randomUUID();
    row.leaseUntil = now + 30000;
    await db.outbox.put(row);
    return row;
  });
}

async function post(op: Operation) {
  try {
    const response = await fetch("/api/offline", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(op),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return response.status;
    const receipt = await response.json();
    return receipt.id === op.id &&
      ["duplicate", "accepted"].includes(receipt.status)
      ? 200
      : 0;
  } catch {
    return 0;
  }
}

async function pause(scope: Scope, hooks: SyncHooks, status: 401 | 403) {
  const paused = await edit(scope, hooks, async (rows) => {
    for (const row of rows) {
      if (row.state === "pending") {
        row.state = "auth";
        await db.outbox.put(row);
      } else if (row.state === "accepted") {
        row.nextAt = Infinity;
        await db.outbox.put(row);
      }
    }
    return true;
  });
  if (paused) await hooks.onAuth?.(status);
}

async function refresh(scope: Scope, hooks: SyncHooks) {
  for (;;) {
    if (hooks.guard && !(await hooks.guard())) return;
    const ids = (await pending(scope)).map((op) => op.id);
    let base;
    try {
      base = await getSnapshot(scope, ids, AbortSignal.timeout(15000));
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status === 401 || status === 403) return pause(scope, hooks, status);
    }
    if (base) {
      try {
        await reconcile(base, hooks.guard);
      } catch (error) {
        if (error instanceof Error && error.message === "outbox_changed")
          continue;
        throw error;
      }
    }
    // An accepted operation still present needs another snapshot, never a POST.
    await edit(scope, hooks, async (rows) => {
      for (const row of rows) {
        if (
          row.state === "accepted" &&
          row.nextAt <= Date.now() &&
          ids.includes(row.id)
        ) {
          defer(row);
          await db.outbox.put(row);
        }
      }
    });
    return;
  }
}

export async function drain(
  scope: Scope,
  hooks: SyncHooks = {},
): Promise<void> {
  const attempted = new Set<string>();
  for (;;) {
    const claimed = await claim(scope, hooks, attempted);
    if (!claimed) break;
    attempted.add(claimed.id);
    const status = await post(claimed.op);
    const updated = await edit(scope, hooks, async (rows) => {
      const row = rows.find((r) => r.id === claimed.id);
      if (!row || row.leaseOwner !== claimed.leaseOwner) return;
      row.leaseUntil = 0;
      delete row.leaseOwner;
      if (status === 200) {
        row.state = "accepted";
        row.attempts = row.nextAt = 0;
      } else if (status === 409 || status === 422) {
        row.state = "review";
        for (const child of rows) {
          if (child.op.dependsOn === row.id && child.state === "pending") {
            child.state = "review";
            await db.outbox.put(child);
          }
        }
      } else if (status === 401 || status === 403) row.state = "auth";
      else defer(row);
      await db.outbox.put(row);
      return true;
    });
    if (!updated) return;
    if (status === 200) hooks.onSynced?.(claimed.id);
    if (status === 401 || status === 403) return pause(scope, hooks, status);
  }
  if ((await pendingRows(scope)).some((r) => r.state === "auth")) return;
  await refresh(scope, hooks);
}

export async function retry(
  scope: Scope,
  id: string,
  hooks: SyncHooks = {},
): Promise<void> {
  await edit(scope, hooks, async (rows) => {
    const target = rows.find((r) => r.id === id);
    if (!target || !readyParent(rows, target)) return;
    const cascade = target.state === "review";
    for (const row of rows) {
      if (row.id !== id && !(cascade && row.op.dependsOn === id)) continue;
      if (row.state === "auth" || row.leaseUntil > Date.now()) continue;
      if (row.state === "review") row.state = "pending";
      row.nextAt = row.attempts = 0;
      await db.outbox.put(row);
    }
  });
  await drain(scope, hooks);
}
