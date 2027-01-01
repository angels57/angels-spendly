import { splitLocale } from "@/i18n/config";
import { installCapture, setSink, type Fields } from "./capture";
import type { ClickAction, Device, Route } from "./catalog";
import {
  classifyError,
  createCooldown,
  createRage,
  RESPONDS,
  watchResponse,
} from "./friction";
import { createTallest, locate } from "./heatmap";
import { HISTORY_KEY } from "./personalization";
import type { Preference } from "./preference";
import { openQueue, purgeOthers } from "./queue";
import { canonicalRoute, type EventV1 } from "./schema";
import {
  advance,
  claimSession,
  expired,
  newSession,
  type SessionState,
  type Signal,
} from "./session";

const KEY = "monai:analytics-session";
const FLUSH_MS = 15_000;

function device(): Device {
  if (matchMedia("(max-width: 700px)").matches) return "mobile";
  return matchMedia("(max-width: 1100px)").matches ? "tablet" : "desktop";
}

const tallest = createTallest();
const measure = () => tallest(window.innerWidth, window.innerHeight);
const viewport = () => ({
  innerHeight: measure(),
  visibleHeight: window.visualViewport?.height ?? window.innerHeight,
  scale: window.visualViewport?.scale ?? 1,
  wide: matchMedia("(min-width: 701px)").matches,
});

const CURRENT = "[aria-current=page],[aria-disabled=true],:disabled";

/** Algo aparece, desaparece o cambia de estado en la página. */
function observeChanges(responded: () => void) {
  const observer = new MutationObserver(responded);
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributeFilter: [
      "aria-busy",
      "aria-current",
      "aria-expanded",
      "aria-label",
      "data-open",
      "disabled",
      "hidden",
      "inert",
    ],
  });
  return () => observer.disconnect();
}

function restore(owner: string): SessionState {
  const fresh = newSession(Date.now());
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (saved?.owner !== owner) return fresh;
    const { id, seq, last } = saved;
    // La visita anterior terminó con su página.
    return { ...fresh, id, seq, last };
  } catch {
    return fresh;
  }
}

export function startRuntime({
  owner,
  preference,
  route: fixedRoute,
  features = [],
  onEvent,
}: {
  owner: string;
  preference: Preference;
  /** El Inicio sin conexión se muestra en cualquier dirección. */
  route?: Route;
  features?: readonly string[];
  onEvent?: (event: EventV1) => void;
}) {
  const queue = openQueue({ owner, ...preference });
  void purgeOthers(owner).catch(() => {});
  let state = restore(owner);
  let written: Promise<void> = Promise.resolve();
  // Hasta confirmar que la sesión es de esta pestaña, todo espera en orden.
  let waiting: (() => void)[] | null = [];
  let stopped = false;
  let release = () => {};

  const run = (task: () => void) => {
    if (waiting) waiting.push(task);
    else if (!stopped) task();
  };

  function put(
    fields: Fields,
    {
      at,
      ...place
    }: Pick<
      SessionState["emit"][number],
      "sessionId" | "viewId" | "seq" | "at" | "route"
    >,
  ) {
    const event = {
      v: 1,
      id: crypto.randomUUID(),
      at: new Date(at).toISOString(),
      release: process.env.NEXT_PUBLIC_APP_VERSION!,
      locale: splitLocale(location.pathname).locale ?? "en",
      device: device(),
      ...place,
      ...fields,
    } as EventV1;
    written = queue.enqueue(event);
    onEvent?.(event);
  }

  function save() {
    try {
      const { id, seq, last } = state;
      sessionStorage.setItem(KEY, JSON.stringify({ owner, id, seq, last }));
    } catch {
      // Sin almacenamiento cada carga es una sesión.
    }
  }

  function step(signal: Signal, now: number) {
    state = advance(state, signal, now);
    for (const { kind, activeMs, ...place } of state.emit)
      put(
        kind === "page_view"
          ? { kind, action: "view" }
          : { kind, action: "active", activeMs: activeMs ?? 0 },
        place,
      );
    save();
  }
  const signal = (next: Signal) => {
    const now = Date.now();
    run(() => step(next, now));
  };

  function send(fields: Fields, passive?: boolean) {
    const at = Date.now();
    run(() => {
      if (!passive) step({ type: "activity" }, at);
      else if (expired(state, at)) return;
      if (!state.route) return;
      put(fields, {
        sessionId: state.id,
        viewId: state.viewId,
        seq: state.seq++,
        at,
        route: state.route,
      });
      save();
    });
  }

  const rage = createRage();
  const ready = createCooldown();
  let unwatch = () => {};
  function friction(action: ClickAction, path: Element[]) {
    const at = Date.now();
    if (rage({ action, viewId: state.viewId, at }))
      send({ kind: "signal", action: "rage_click", target: action }, true);
    unwatch();
    // Tocar la sección en la que ya se está no tiene por qué hacer nada.
    if (!RESPONDS.has(action) || path.some((e) => e.matches(CURRENT))) return;
    unwatch = watchResponse(observeChanges, () => {
      if (ready("dead" + action, Date.now()))
        send({ kind: "signal", action: "dead_click", target: action }, true);
    });
  }
  function failure(reason: unknown) {
    const action = classifyError(reason);
    if (action && ready(action, Date.now()))
      send({ kind: "signal", action }, true);
  }
  const onError = (event: ErrorEvent) => {
    if (!event.message.startsWith("ResizeObserver")) failure(event.error);
  };
  const onRejection = (event: PromiseRejectionEvent) => failure(event.reason);

  // En la misma fila que los eventos: antes de reclamar la sesión no hay nada
  // escrito y el envío saldría vacío.
  const flush = () => run(() => void written.then(() => queue.flush()));
  const hide = () => {
    unwatch();
    signal({ type: "hide" });
    flush();
  };
  const visibility = () => {
    if (document.visibilityState === "hidden") hide();
    else signal({ type: "show" });
  };
  const shown = (event: PageTransitionEvent) => {
    if (event.persisted) signal({ type: "show" });
  };

  const cleanup = [
    setSink({
      send,
      session: () => (expired(state, Date.now()) ? null : state.id),
    }),
    installCapture(document, ({ action, path }, event) => {
      const place = features.includes("heatmap")
        ? locate(event, path, viewport())
        : null;
      send({ kind: "click", action, ...place });
      if (features.includes("friction")) friction(action, path);
    }),
  ];
  measure();
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", shown);
  window.addEventListener("online", flush);
  if (features.includes("friction")) {
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
  }
  const timer = setInterval(flush, FLUSH_MS);

  void claimSession(() => state.id).then((claim) => {
    release = claim.release;
    if (stopped) return release();
    if (!claim.mine) state = newSession(Date.now());
    const tasks = waiting ?? [];
    waiting = null;
    tasks.forEach((task) => task());
  });

  return {
    view(pathname: string, fresh: boolean) {
      signal({
        type: "view",
        route: fixedRoute ?? canonicalRoute(pathname),
        fresh,
      });
    },
    stop() {
      stopped = true;
      cleanup.forEach((fn) => fn());
      unwatch();
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", shown);
      window.removeEventListener("online", flush);
      clearInterval(timer);
      release();
      queue.close();
    },
  };
}

/** Al revocar no queda nada pendiente en el dispositivo. */
export function forgetSession() {
  try {
    for (const name of [KEY, HISTORY_KEY, "monai:analytics-pending"])
      sessionStorage.removeItem(name);
  } catch {
    // Nada guardado.
  }
}
