import type { Scope } from "./model";
import { getSnapshot, reconcile } from "./snapshot";
import { db, pending, sameScope } from "./store";

export const sessionChannel = "monai-offline-session";
const key = "session";
type Control = { generation: string; active?: Scope; identity?: Scope };

async function control() {
  return (await db.control.get(key))?.value as Control | undefined;
}
async function write(identity?: Scope, active?: Scope) {
  const value: Control = { generation: crypto.randomUUID(), identity, active };
  await db.control.put({ key, value });
  return value;
}
function notify() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined")
    return;
  try {
    const channel = new BroadcastChannel(sessionChannel);
    channel.postMessage("changed");
    channel.close();
  } catch {
    /* Dexie liveQuery also observes control. */
  }
}

async function invalidate(generation?: string) {
  const changed = await db.transaction("rw", db.control, async () => {
    const previous = await control();
    if (generation && previous?.generation !== generation) return false;
    await write(previous?.identity);
    return true;
  });
  if (changed) notify();
}
export async function lock(): Promise<void> {
  await invalidate();
}

export async function readSession(expected?: Scope) {
  const current = await control();
  const scope = current?.active;
  if (!scope || (expected && !sameScope(scope, expected))) return null;
  const generation = current.generation;
  return {
    scope,
    generation,
    hooks: {
      guard: async () => (await control())?.generation === generation,
      onAuth: async (status: 401 | 403) => {
        if (status === 401 || status === 403) await invalidate(generation);
      },
    },
  };
}

// Only a matching server response may unlock a previously consented scope.
async function restore(scope: Scope, generation: string) {
  for (;;) {
    if ((await control())?.generation !== generation)
      throw new Error("session_changed");
    const ids = (await pending(scope)).map((op) => op.id);
    const base = await getSnapshot(scope, ids, AbortSignal.timeout(15000));
    try {
      await db.transaction(
        "rw",
        db.control,
        db.snapshots,
        db.outbox,
        async () => {
          if ((await control())?.generation !== generation)
            throw new Error("session_changed");
          await reconcile(base);
          const saved = await db.snapshots.get([scope.userId, scope.listId]);
          if (!saved || !sameScope(saved, scope))
            throw new Error("invalid_snapshot");
          await db.outbox
            .where("[userId+listId]")
            .equals([scope.userId, scope.listId])
            .filter(
              (row) =>
                sameScope(row.op.scope, scope) &&
                (row.state === "auth" || row.state === "accepted"),
            )
            .modify((row) => {
              if (row.state === "auth") row.state = "pending";
              row.nextAt = row.leaseUntil = 0;
              delete row.leaseOwner;
            });
          await write(scope, scope);
        },
      );
      notify();
      return;
    } catch (error) {
      if (!(error instanceof Error && error.message === "outbox_changed"))
        throw error;
    }
  }
}

export async function activate(scope: Scope): Promise<void> {
  const next = await db.transaction("rw", db.control, () => write(scope));
  notify();
  if (typeof navigator !== "undefined") {
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* Persistence is optional. */
    }
  }
  await restore(scope, next.generation);
}

// Called once per authenticated layout mount, never in response to a lock event.
export async function verifySession(scope: Scope) {
  const result = await db.transaction(
    "rw",
    db.control,
    db.snapshots,
    async () => {
      const previous = await control();
      if (previous?.active && sameScope(previous.active, scope)) return;
      const saved = await db.snapshots.get([scope.userId, scope.listId]);
      if (!previous?.identity && !saved) return;
      const changed =
        !previous?.identity || !sameScope(previous.identity, scope);
      const next = changed ? await write(saved ? scope : undefined) : previous;
      return {
        changed,
        generation: next.generation,
        resume: saved && sameScope(saved, scope),
      };
    },
  );
  if (result?.changed) notify();
  if (result?.resume) await restore(scope, result.generation);
}

export function pendingCount(scope: Scope) {
  return db.outbox.where("userId").equals(scope.userId).count();
}
export async function forget(scope: Scope, discard: boolean): Promise<void> {
  await db.transaction("rw", db.control, db.snapshots, db.outbox, async () => {
    const previous = await control();
    if (previous?.identity && previous.identity.userId !== scope.userId)
      throw new Error("session_changed");
    if (!discard && (await pendingCount(scope))) throw new Error("pending");
    await db.outbox.where("userId").equals(scope.userId).delete();
    await db.snapshots.where("userId").equals(scope.userId).delete();
    await write();
  });
  notify();
}
