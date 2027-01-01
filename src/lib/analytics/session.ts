import type { Route } from "./catalog";

export const IDLE_MS = 30 * 60_000;

type Emitted = {
  kind: "page_view" | "active_time";
  sessionId: string;
  viewId: string;
  seq: number;
  at: number;
  route: Route;
  activeMs?: number;
};

export type SessionState = {
  id: string;
  seq: number;
  viewId: string;
  /** Null en páginas que no se observan. */
  route: Route | null;
  /** Última actividad de la persona, no de la app. */
  last: number;
  visibleSince: number | null;
  /** Eventos que produce el último paso. */
  emit: Emitted[];
};

export type Signal =
  | { type: "view"; route: Route | null; fresh?: boolean }
  | { type: "activity" | "hide" | "show" };

export const newSession = (now: number): SessionState => ({
  id: crypto.randomUUID(),
  seq: 0,
  viewId: crypto.randomUUID(),
  route: null,
  last: now,
  visibleSince: now,
  emit: [],
});

export const expired = (state: SessionState, now: number) =>
  now - state.last >= IDLE_MS;

function emit(
  s: SessionState,
  kind: Emitted["kind"],
  at: number,
  activeMs?: number,
) {
  if (!s.route) return;
  s.emit.push({
    kind,
    sessionId: s.id,
    viewId: s.viewId,
    seq: s.seq++,
    at,
    route: s.route,
    ...(activeMs !== undefined && { activeMs }),
  });
}

// Cierra el intervalo visible abierto, si lo hay.
function pause(s: SessionState, until: number) {
  const ms = s.visibleSince === null ? 0 : until - s.visibleSince;
  s.visibleSince = null;
  if (ms > 0) emit(s, "active_time", until, ms);
}

export function advance(
  state: SessionState,
  signal: Signal,
  now: number,
): SessionState {
  const s: SessionState = { ...state, emit: [] };
  if (signal.type === "hide") {
    // El equipo pudo suspenderse con la app a la vista.
    pause(s, expired(s, now) ? s.last : now);
    return s;
  }
  const rotated = expired(s, now);
  const route = signal.type === "view" ? signal.route : s.route;
  const changed = signal.type === "view" && (signal.fresh || route !== s.route);
  if (rotated || changed) {
    // Una sesión vencida terminó en su última actividad.
    pause(s, rotated ? s.last : now);
    if (rotated) {
      s.id = crypto.randomUUID();
      s.seq = 0;
    }
    s.viewId = crypto.randomUUID();
    s.route = route;
    emit(s, "page_view", now);
  }
  s.last = now;
  s.visibleSince ??= now;
  return s;
}

/**
 * Duplicar una pestaña copia sessionStorage. Pregunta si otra pestaña ya usa
 * la sesión y, mientras viva, responde a las que pregunten por la suya.
 */
export async function claimSession(
  current: () => string,
  { name = "monai-analytics-session", waitMs = 100 } = {},
) {
  if (typeof BroadcastChannel === "undefined")
    return { mine: true, release() {} };
  const channel = new BroadcastChannel(name);
  const tab = crypto.randomUUID();
  let mine = true;
  let settled = false;
  channel.onmessage = ({ data }) => {
    if (data.taken === tab) mine = false;
    else if (settled && data.ask === current())
      channel.postMessage({ taken: data.tab });
  };
  channel.postMessage({ ask: current(), tab });
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  settled = true;
  return { mine, release: () => channel.close() };
}
