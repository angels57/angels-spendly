import { expect, it } from "vitest";
import { event, START, uuid } from "./fixtures.test-support";
import { ruleSchema, type Rule } from "./rule-schema";
import { evaluate, pick } from "./rules";

const rule: Rule = {
  id: "manual_after_voice",
  version: 1,
  when: {
    action: "voice_failed",
    count: 3,
    minutes: 10,
    reset: ["voice_success", "save_success"],
  },
  then: "suggest_manual",
  priority: 10,
  cooldownMinutes: 0,
};
const MIN = 60_000;
const at = (ms: number) => new Date(START + ms).toISOString();
/** Acciones de una sesión, una por minuto. */
const flow = (...actions: string[]) =>
  actions.map((action, seq) =>
    event(seq, { kind: "flow", action, at: at(seq * MIN) }),
  );
const threeFailures = flow("voice_failed", "voice_failed", "voice_failed");
const now = START + 3 * MIN;

it("tres fallos de voz seguidos sugieren escribir", () => {
  expect(evaluate(rule, threeFailures, now)).toEqual(["suggest_manual"]);
});

it("dos fallos no bastan, y un éxito reinicia la cuenta", () => {
  expect(evaluate(rule, threeFailures.slice(1), now)).toEqual([]);
  for (const reset of ["voice_success", "save_success"])
    expect(
      evaluate(
        rule,
        flow("voice_failed", "voice_failed", reset, "voice_failed"),
        now,
      ),
    ).toEqual([]);
  expect(
    evaluate(
      rule,
      [...threeFailures, ...flow("x", "x", "x", "voice_success").slice(3)],
      now + MIN,
    ),
  ).toEqual([]);
});

it("los fallos deben caber en la ventana", () => {
  expect(evaluate(rule, threeFailures, START + 10 * MIN)).toHaveLength(1);
  expect(evaluate(rule, threeFailures, START + 10 * MIN + 1)).toEqual([]);
});

it("un evento que llega tarde ocupa su sitio, no el último", () => {
  const late = flow(
    "voice_failed",
    "voice_failed",
    "voice_success",
    "voice_failed",
  );
  expect(
    evaluate(rule, [late[0], late[1], late[3], late[2]], now + MIN),
  ).toEqual([]);
});

it("sugiere una vez por sesión y respeta el enfriamiento entre sesiones", () => {
  const shown = event(9, {
    kind: "suggestion",
    action: "suggestion_shown",
    rule: rule.id,
    ruleVersion: 1,
    at: at(2 * MIN + 1),
  });
  expect(evaluate(rule, [...threeFailures, shown], now)).toEqual([]);
  const before = { ...shown, sessionId: uuid(99), at: at(-20 * MIN) };
  const history = [before, ...threeFailures];
  expect(evaluate(rule, history, now)).toHaveLength(1);
  expect(evaluate({ ...rule, cooldownMinutes: 60 }, history, now)).toEqual([]);
});

it("los fallos de otra sesión no cuentan", () => {
  const [first, ...rest] = threeFailures;
  expect(
    evaluate(rule, [{ ...first, sessionId: uuid(99) }, ...rest], now),
  ).toEqual([]);
});

it("solo actúa durante su vigencia", () => {
  expect(evaluate({ ...rule, from: at(4 * MIN) }, threeFailures, now)).toEqual(
    [],
  );
  expect(evaluate({ ...rule, until: at(3 * MIN) }, threeFailures, now)).toEqual(
    [],
  );
  expect(
    evaluate({ ...rule, from: at(0), until: at(4 * MIN) }, threeFailures, now),
  ).toHaveLength(1);
});

it("dos reglas incompatibles: gana la prioridad y desempata el id", () => {
  const a = { ...rule, id: "a" };
  const b = { ...rule, id: "b" };
  expect(pick([b, a], threeFailures, now)?.id).toBe("a");
  expect(pick([a, { ...b, priority: 11 }], threeFailures, now)?.id).toBe("b");
  expect(pick([], threeFailures, now)).toBeNull();
});

it("rechaza código, selectores, enlaces y acciones financieras", () => {
  const ok = (change: object) =>
    ruleSchema.safeParse({ ...rule, ...change }).success;
  expect(ok({})).toBe(true);
  for (const then of ["delete_transaction", "https://x.co", "alert(1)", ".nav"])
    expect(ok({ then })).toBe(false);
  expect(ok({ script: "alert(1)" })).toBe(false);
  expect(ok({ id: "A b" })).toBe(false);
  expect(ok({ when: { ...rule.when, selector: "#x" } })).toBe(false);
  expect(ok({ when: { ...rule.when, action: "otra" } })).toBe(false);
  expect(ok({ when: { ...rule.when, count: 0 } })).toBe(false);
  expect(ok({ from: at(2), until: at(1) })).toBe(false);
});
