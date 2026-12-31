import type { Scope } from "./model";
import { getSnapshot, reconcile, type Snapshot } from "./snapshot";
import { db, pending, pendingRows, sameScope } from "./store";

export const sessionChannel = "monai-offline-session";
const key = "session";
// No financial or account data. An inaccessible database is safe to skip
// only on a device where activation never committed (or was cleared).
const marker = "monai:offline-enabled";
function enabled() {
  return localStorage.getItem(marker) === "1";
}

// Usado solo para elegir la interfaz. El cierre de sesión sigue comprobando
// el marcador sin ocultar errores para no perder pendientes.
export function deviceEnabled() {
  try {
    return enabled();
  } catch {
    return false;
  }
}

type Control = {
  generation: string;
  active?: Scope;
  identity?: Scope;
  locked?: boolean;
};

async function control() {
  return (await db.control.get(key))?.value as Control | undefined;
}
async function write(identity?: Scope, active?: Scope, locked = false) {
  const value: Control = {
    generation: crypto.randomUUID(),
    identity,
    active,
    locked,
  };
  await db.control.put({ key, value });
  return value;
}
function notify() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(sessionChannel));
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
    await write(previous?.identity, undefined, true);
    return true;
  });
  if (changed) notify();
}
export async function lock(): Promise<void> {
  await invalidate();
}

export async function readSession(expected?: Scope) {
  if (!deviceEnabled()) return null;
  const current = await control();
  const scope = current?.active;
  if (!scope || !enabled() || (expected && !sameScope(scope, expected)))
    return null;
  const generation = current.generation;
  return {
    scope,
    generation,
    hooks: {
      guard: async () =>
        enabled() && (await control())?.generation === generation,
      onAuth: async (status: 401 | 403) => {
        if (status === 401 || status === 403) await invalidate(generation);
      },
    },
  };
}

// Keep observing control after marker removal so an open tab can distinguish
// explicit logout from disabling local storage while staying signed in.
export async function readAccess(expected: Scope) {
  const current = await control();
  if (
    current?.locked ||
    (current?.identity && current.identity.userId !== expected.userId)
  )
    return "locked" as const;
  return readSession(expected);
}

// Only a matching server response may unlock a previously consented scope.
async function restore(scope: Scope, generation: string | undefined) {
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
          const currency = await pendingCurrency(scope);
          if (currency && currency !== scope.currency)
            throw new Error("pending_currency");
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
          localStorage.setItem(marker, "1");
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
  const generation = (await control())?.generation;
  if (typeof navigator !== "undefined") {
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* Persistence is optional. */
    }
  }
  await restore(scope, generation);
}

// Called once per authenticated layout mount, never in response to a lock event.
export async function verifySession(scope: Scope) {
  if (!deviceEnabled()) return;
  const result = await db.transaction(
    "rw",
    db.control,
    db.snapshots,
    db.outbox,
    async () => {
      const previous = await control();
      let interrupted = false;
      if (previous?.active && sameScope(previous.active, scope)) {
        interrupted = (await pendingRows(scope)).some(
          (row) =>
            row.state === "auth" ||
            (row.state === "accepted" && row.nextAt === Infinity),
        );
        if (!interrupted) return;
      }
      const saved = await db.snapshots.get([scope.userId, scope.listId]);

      const changed =
        !previous?.identity || !sameScope(previous.identity, scope);
      const next = interrupted ? await write(scope, undefined, true) : previous;
      return {
        changed,
        interrupted,
        generation: next?.generation,
        resume: saved && enabled() && sameScope(saved, scope),
      };
    },
  );
  if (!result) return;
  if (result.interrupted) notify();
  if (result.resume) return restore(scope, result.generation);
  if (!result.changed) return;

  // Confirm the new account before revoking another tab's access. Without
  // prior consent for this scope, discard the snapshot instead of saving it.
  await getSnapshot(scope, [], AbortSignal.timeout(15000));
  await db.transaction("rw", db.control, async () => {
    if ((await control())?.generation !== result.generation)
      throw new Error("session_changed");
    await write(scope);
  });
  notify();
}

export async function pendingCurrency(scope: Scope) {
  const row = await db.outbox
    .where("[userId+listId]")
    .equals([scope.userId, scope.listId])
    .first();
  return row?.op.scope.currency ?? null;
}

export function pendingCount(scope: Scope) {
  return db.outbox.where("userId").equals(scope.userId).count();
}
export async function forget(
  scope: Scope,
  discard: boolean,
  signingOut = false,
): Promise<void> {
  await db.transaction("rw", db.control, db.snapshots, db.outbox, async () => {
    const previous = await control();
    if (previous?.identity && previous.identity.userId !== scope.userId)
      throw new Error("session_changed");
    if (!discard && (await pendingCount(scope))) throw new Error("pending");
    await db.outbox.where("userId").equals(scope.userId).delete();
    await db.snapshots.where("userId").equals(scope.userId).delete();
    await write(undefined, undefined, signingOut);
  });
  await db.transaction("r", db.snapshots, db.outbox, async () => {
    if (!(await db.snapshots.count()) && !(await db.outbox.count())) {
      try {
        localStorage.removeItem(marker);
      } catch {
        /* No remaining local data. */
      }
    }
  });
  notify();
}

export async function prepareSignOut(scope: Scope, discard: boolean) {
  try {
    await forget(scope, discard, true);
  } catch (error) {
    if (
      db.isOpen() ||
      !(error instanceof Error) ||
      ![
        "MissingAPIError",
        "OpenFailedError",
        "SecurityError",
        "InvalidStateError",
        "DatabaseClosedError",
      ].includes(error.name) ||
      enabled()
    )
      throw error;
  }
}

export function readSavedHome({
  scope,
  hooks,
}: NonNullable<Awaited<ReturnType<typeof readSession>>>) {
  return db.transaction("r", db.control, db.snapshots, db.outbox, async () => {
    // Solicitar las tres lecturas antes de ceder el control al navegador.
    const [active, saved, rows] = await Promise.all([
      hooks.guard(),
      db.snapshots.get([scope.userId, scope.listId]),
      pendingRows(scope),
    ]);
    if (!active || !saved || !sameScope(saved, scope)) return null;
    return { base: saved.value as Snapshot, rows };
  });
}
