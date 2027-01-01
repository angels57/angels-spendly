import type { AllowedAction, Rule } from "./rule-schema";
import type { EventV1 } from "./schema";

export type RuleEvent = Pick<
  EventV1,
  "seq" | "at" | "sessionId" | "kind" | "action"
> & { rule?: string };

const time = (event: RuleEvent) => Date.parse(event.at);

/** La sesión más reciente, en el orden en que ocurrió. */
function currentSession(history: RuleEvent[]) {
  const last = history.reduce<RuleEvent | null>(
    (latest, event) => (!latest || time(event) > time(latest) ? event : latest),
    null,
  );
  return history
    .filter((event) => event.sessionId === last?.sessionId)
    .sort((a, b) => a.seq - b.seq);
}

function matches(rule: Rule, history: RuleEvent[], now: number) {
  const { action, count, minutes, reset } = rule.when;
  if (rule.from && now < Date.parse(rule.from)) return false;
  if (rule.until && now >= Date.parse(rule.until)) return false;

  const session = currentSession(history);
  // También el grupo de control de un experimento pasa una sola vez.
  const decided = (event: RuleEvent) =>
    event.kind === "suggestion" || event.kind === "experiment";
  if (session.some(decided)) return false;
  const cooldown = rule.cooldownMinutes * 60_000;
  if (
    history.some(
      (event) =>
        decided(event) &&
        event.rule === rule.id &&
        now - time(event) < cooldown,
    )
  )
    return false;

  let streak: RuleEvent[] = [];
  for (const event of session) {
    if (event.kind !== "flow") continue;
    if (event.action === action) streak.push(event);
    else if ((reset as string[]).includes(event.action)) streak = [];
  }
  return (
    streak.filter((event) => now - time(event) <= minutes * 60_000).length >=
    count
  );
}

/** Una sola regla a la vez: mayor prioridad y, si empatan, menor id. */
export function pick<R extends Rule>(
  rules: R[],
  history: RuleEvent[],
  now: number,
): R | null {
  return (
    rules
      .filter((rule) => matches(rule, history, now))
      .sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1))[0] ??
    null
  );
}

export function evaluate(
  rule: Rule,
  history: RuleEvent[],
  now: number,
): AllowedAction[] {
  return matches(rule, history, now) ? [rule.then] : [];
}
