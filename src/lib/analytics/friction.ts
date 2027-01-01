import type { ClickAction, SignalCode } from "./catalog";

const RAGE_CLICKS = 5;
const RAGE_MS = 3_000;
const COOLDOWN_MS = 10_000;
const RESPONSE_MS = 2_000;

/** Un clic repetido aquí es uso normal, o no apunta a nada. */
const IGNORED = new Set<ClickAction>(["other", "nav_toggle"]);

/** Controles que siempre deben navegar, abrir algo o mostrar que trabajan. */
export const RESPONDS = new Set<ClickAction>([
  "nav_home",
  "nav_transactions",
  "nav_plan",
  "nav_categories",
  "nav_recurring",
  "nav_report",
  "nav_settings",
  "nav_more",
  "add_open",
  "voice_toggle",
]);

export function createCooldown() {
  const last = new Map<string, number>();
  return (key: string, now: number) => {
    if (now - (last.get(key) ?? -Infinity) < COOLDOWN_MS) return false;
    last.set(key, now);
    return true;
  };
}

/** Devuelve true en el clic que completa una ráfaga sobre el mismo control. */
export function createRage() {
  const ready = createCooldown();
  let key = "";
  let times: number[] = [];
  return (click: { action: ClickAction; viewId: string; at: number }) => {
    if (IGNORED.has(click.action)) return false;
    const next = click.viewId + click.action;
    if (next !== key) times = [];
    key = next;
    times = [...times, click.at].filter((at) => click.at - at <= RAGE_MS);
    return times.length >= RAGE_CLICKS && ready(key, click.at);
  };
}

/**
 * Espera 2 s a que la página reaccione. `observe` avisa de cualquier cambio
 * visible (también un indicador de carga) y devuelve cómo dejar de mirar.
 */
export function watchResponse(
  observe: (responded: () => void) => () => void,
  onDead: () => void,
) {
  const timer = setTimeout(() => {
    stop();
    onDead();
  }, RESPONSE_MS);
  const cancel = () => {
    clearTimeout(timer);
    stop();
  };
  const stop = observe(cancel);
  return cancel;
}

/** Solo un código: el mensaje podría contener datos de la persona. */
export function classifyError(reason: unknown): SignalCode | null {
  const { name = "", message = "" } =
    reason instanceof Error || reason instanceof DOMException ? reason : {};
  if (name === "AbortError") return null;
  if (!name) return "error_unknown";
  if (name === "ChunkLoadError" || /dynamically imported/i.test(message))
    return "error_chunk";
  if (
    name === "TimeoutError" ||
    name === "NetworkError" ||
    (name === "TypeError" && /fetch|network|load failed/i.test(message))
  )
    return "error_network";
  return "error_script";
}
