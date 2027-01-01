import Dexie, { type Table } from "dexie";
import { MAX_BATCH, type EventV1 } from "./schema";

const PREFIX = "monai-analytics-";
const MAX_EVENTS = 1000;
const MAX_AGE_MS = 24 * 3_600_000;
const MAX_WAIT_MS = 300_000;

type Row = { n?: number; version: number; savedAt: number; event: EventV1 };

/** Borra las colas que otra cuenta dejó en este dispositivo. */
export async function purgeOthers(owner: string) {
  const names = await Dexie.getDatabaseNames();
  for (const name of names)
    if (name.startsWith(PREFIX) && name !== PREFIX + owner)
      await Dexie.delete(name);
}

/**
 * Cola en una base propia por cuenta, separada de los movimientos. Ningún
 * fallo sale de aquí: perder analítica es aceptable, molestar a la app no.
 */
export function openQueue(
  {
    owner,
    device,
    version,
  }: { owner: string; device: string; version: number },
  {
    send = (...args) => fetch(...args),
    now = Date.now,
  }: { send?: typeof fetch; now?: () => number } = {},
) {
  const db = new Dexie(PREFIX + owner) as Dexie & {
    events: Table<Row, number>;
  };
  db.version(1).stores({ events: "++n" });
  const abort = new AbortController();
  let stopped = false;
  let failures = 0;
  let nextAt = 0;
  let running: Promise<void> | null = null;

  async function enqueue(event: EventV1): Promise<void> {
    if (abort.signal.aborted) return;
    try {
      await db.events.add({ version, savedAt: now(), event });
      const count = await db.events.count();
      if (count > MAX_EVENTS)
        await db.events
          .orderBy("n")
          .limit(count - MAX_EVENTS)
          .delete();
      if (count >= MAX_BATCH) void flush();
    } catch {
      // Sin espacio o base cerrada.
    }
  }

  async function post(rows: Row[]) {
    try {
      const response = await send("/api/analytics/events", {
        method: "POST",
        cache: "no-store",
        // Permite terminar el envío al ocultar o cerrar la página.
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "x-analytics-device": `${device}:${version}`,
        },
        body: JSON.stringify({ events: rows.map((row) => row.event) }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok) return { status: response.status, acked: [] };
      const { acked } = await response.json();
      return { status: 200, acked: acked as string[] };
    } catch {
      return { status: 0, acked: [] };
    }
  }

  async function drain() {
    while (!stopped && !abort.signal.aborted && now() >= nextAt) {
      const limit = now() - MAX_AGE_MS;
      await db.events
        .filter((row) => row.version !== version || row.savedAt < limit)
        .delete();
      const rows = await db.events.orderBy("n").limit(MAX_BATCH).toArray();
      if (!rows.length) return;
      const { status, acked } = await post(rows);
      if (abort.signal.aborted) return;
      if (status === 401 || status === 403) {
        stopped = true;
      } else if (status === 400 || status === 413) {
        await db.events.bulkDelete(rows.map((row) => row.n!));
      } else if (acked.length) {
        failures = nextAt = 0;
        await db.events.bulkDelete(
          rows.filter((row) => acked.includes(row.event.id)).map((r) => r.n!),
        );
      } else {
        nextAt = now() + Math.min(MAX_WAIT_MS, 5_000 * 2 ** failures++);
      }
    }
  }

  function flush(): Promise<void> {
    running ??= drain()
      .catch(() => {})
      .finally(() => {
        running = null;
      });
    return running;
  }

  function close() {
    abort.abort();
    db.close();
  }

  return {
    enqueue,
    flush,
    close,
    /** Al revocar: cancela el envío en curso y borra lo pendiente. */
    async purge() {
      close();
      await Dexie.delete(PREFIX + owner).catch(() => {});
    },
    size: () => db.events.count(),
    nextAt: () => nextAt,
  };
}
export type Queue = ReturnType<typeof openQueue>;
