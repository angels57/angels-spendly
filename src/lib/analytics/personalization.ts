import type { Preference } from "./preference";
import type { ActiveRule } from "./rule-admin";
import type { Rule } from "./rule-schema";
import { pick, type RuleEvent } from "./rules";
import type { EventV1 } from "./schema";

export const HISTORY_KEY = "monai:analytics-history";
const MAX_HISTORY = 100;
const KINDS = ["flow", "suggestion", "experiment"];

/** Exige el permiso de sugerencias, además del de datos de uso. */
export function chooseSuggestion<R extends Rule>(
  preference: Pick<Preference, "enabled" | "personalization"> | null,
  history: RuleEvent[],
  rules: R[],
  now: number,
): R | null {
  if (!preference?.enabled || !preference.personalization) return null;
  return pick(rules, history, now);
}

type Box = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Decide en el dispositivo, con lo ocurrido en esta pestaña. Las reglas viven
 * solo en memoria: sin servidor la app se comporta como siempre.
 */
export function createAdvisor({
  storage = () => sessionStorage as Box,
  now = Date.now,
} = {}) {
  const listeners = new Set<() => void>();
  let rules: ActiveRule[] = [];
  let on = false;
  let current: ActiveRule | null = null;
  let session: string | null = null;
  let claimed = false;

  function set(next: ActiveRule | null) {
    if (next === current) return;
    current = next;
    claimed = false;
    listeners.forEach((listener) => listener());
  }
  function read(): RuleEvent[] {
    try {
      return JSON.parse(storage().getItem(HISTORY_KEY) ?? "[]");
    } catch {
      return [];
    }
  }

  return {
    start(next: ActiveRule[]) {
      on = true;
      rules = next;
      // Al recargar, una oferta a la vista sigue solo si no ha cambiado.
      const same = JSON.stringify(current);
      if (!next.some((rule) => JSON.stringify(rule) === same)) set(null);
    },
    stop() {
      on = false;
      rules = [];
      set(null);
    },
    observe(event: EventV1) {
      if (!on || !KINDS.includes(event.kind)) return;
      const { seq, at, sessionId, kind, action } = event;
      const rule = "rule" in event ? event.rule : undefined;
      const history = [
        ...read(),
        { seq, at, sessionId, kind, action, rule },
      ].slice(-MAX_HISTORY);
      try {
        storage().setItem(HISTORY_KEY, JSON.stringify(history));
      } catch {
        return; // Sin memoria no se podría respetar «una vez por sesión».
      }
      if (current) {
        const solved = (current.when.reset as string[]).includes(action);
        if (solved || sessionId !== session) set(null);
        return;
      }
      session = sessionId;
      const permitted = { enabled: true, personalization: true };
      set(chooseSuggestion(permitted, history, rules, now()));
    },
    offer: () => current,
    /** True una sola vez por sugerencia: quien la muestra la registra. */
    claim() {
      if (!current || claimed) return false;
      claimed = true;
      return true;
    },
    close: () => set(null),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
export const advisor = createAdvisor();
