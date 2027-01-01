import { currentSession, track } from "./capture";
import type { FlowAction } from "./catalog";

const RESULTS = {
  open: "add_open",
  listen: "voice_start",
  heard: "voice_success",
  unheard: "voice_failed",
  typed: "manual_start",
  queued: "save_pending",
  saved: "save_success",
  synced: "save_success",
  rejected: "save_failed",
} as const satisfies Record<string, FlowAction>;

/** attempt: identificador efímero. No sale del dispositivo. */
export type FlowSignal = { attempt: string; type: keyof typeof RESULTS };

export function createJourney() {
  const seen = new Set<string>();
  return ({ attempt, type }: FlowSignal): FlowAction | null => {
    const action = RESULTS[type];
    const key = attempt + action;
    if (seen.has(key)) return null;
    seen.add(key);
    return action;
  };
}
export const outcome = createJourney();

export function report(signal: FlowSignal) {
  const action = outcome(signal);
  if (action) track("flow", action);
}

/**
 * Un registro: desde que se abre hasta que se guarda. Si la sesión cambia con
 * el formulario abierto, vuelve a contar como abierto en la nueva.
 */
export function createEntry() {
  let attempt: string | null = null;
  let session: string | null = null;
  return {
    step(type: "open" | "typed") {
      if (!attempt || session !== currentSession()) {
        attempt = crypto.randomUUID();
        report({ attempt, type: "open" });
        // Informar puede haber empezado la sesión.
        session = currentSession();
      }
      report({ attempt, type });
    },
    reset() {
      attempt = null;
    },
  };
}

// Guardados de esta pestaña que esperan conexión. sessionStorage sobrevive a
// la recarga que hace la app al recuperar la red.
const KEY = "monai:analytics-pending";
function pending(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}
function remember(rows: Record<string, string>) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // Sin almacenamiento el guardado queda como pendiente en el informe.
  }
}

export function queued(operation: string) {
  const session = currentSession();
  if (!session) return;
  remember({ ...pending(), [operation]: session });
  report({ attempt: operation, type: "queued" });
}

/** Callback de la sincronización. El identificador no llega al evento. */
export function synced(operation: string) {
  const { [operation]: session, ...rest } = pending();
  if (!session) return;
  remember(rest);
  if (session !== currentSession()) return;
  const action = outcome({ attempt: operation, type: "synced" });
  if (action) track("flow", action, undefined, true);
}
