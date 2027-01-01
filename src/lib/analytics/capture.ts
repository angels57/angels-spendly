import { CLICKS, type ClickAction } from "./catalog";
import type { EventV1 } from "./schema";

type Base =
  | "v"
  | "id"
  | "sessionId"
  | "viewId"
  | "seq"
  | "at"
  | "route"
  | "release"
  | "locale"
  | "device";
type Without<E> = E extends EventV1 ? Omit<E, Base> : never;
/** Lo propio de cada evento. El observador añade el resto. */
export type Fields = Without<EventV1>;
type Kind = Fields["kind"];
type Of<K extends Kind> = Extract<Fields, { kind: K }>;
type Extras<K extends Kind> = Omit<Of<K>, "kind" | "action">;

export type Sink = {
  /** passive: no lo hizo la persona, así que no prolonga la sesión. */
  send: (fields: Fields, passive?: boolean) => void;
  /** Sesión vigente, o null si venció. */
  session: () => string | null;
};
let sink: Sink | null = null;

/** Solo hay destino mientras la captura está permitida. */
export function setSink(next: Sink) {
  sink = next;
  return () => {
    if (sink === next) sink = null;
  };
}
export const currentSession = () => sink?.session() ?? null;

export function track<K extends Kind>(
  kind: K,
  action: Of<K>["action"],
  extras?: Extras<K>,
  passive?: boolean,
): void {
  try {
    const fields = { kind, action, ...extras } as unknown as Fields;
    if (passive) sink?.send(fields, true);
    else sink?.send(fields);
  } catch {
    // La analítica nunca interrumpe la app.
  }
}

const PRIVATE = "[data-private],input,textarea,select,option,[contenteditable]";

export type Click = { action: ClickAction; path: Element[] };

/** Solo lee data-action. Nunca texto, valores ni enlaces. */
export function captureClick(event: MouseEvent): Click | null {
  const path = event
    .composedPath()
    .filter((node): node is Element => "matches" in node);
  if (path.some((element) => element.matches(PRIVATE))) return null;
  const code = path
    .find((element) => element.matches("[data-action]"))
    ?.getAttribute("data-action");
  return { action: CLICKS.find((action) => action === code) ?? "other", path };
}

let uninstall: (() => void) | null = null;

/** Un único observador: instalarlo otra vez sustituye al anterior. */
export function installCapture(
  target: EventTarget,
  onClick: (click: Click, event: MouseEvent) => void,
) {
  uninstall?.();
  const listener = (event: Event) => {
    const click = captureClick(event as MouseEvent);
    if (click) onClick(click, event as MouseEvent);
  };
  target.addEventListener("click", listener, true);
  const remove = () => {
    target.removeEventListener("click", listener, true);
    if (uninstall === remove) uninstall = null;
  };
  uninstall = remove;
  return remove;
}
