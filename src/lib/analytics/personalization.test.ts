import { expect, it, vi } from "vitest";
import { event, START, uuid } from "./fixtures.test-support";
import { chooseSuggestion, createAdvisor } from "./personalization";
import type { Rule } from "./rule-schema";

const rule: Rule = {
  id: "manual_after_voice",
  version: 2,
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
const step = (seq: number, action: string, change = {}) =>
  event(seq, {
    kind: "flow",
    action,
    at: new Date(START + seq * 1000).toISOString(),
    ...change,
  });
const threeFailures = [0, 1, 2].map((seq) => step(seq, "voice_failed"));
const now = START + 3000;

it("sin permiso propio no hay sugerencia", () => {
  const disabled = { enabled: true, personalization: false };
  const on = { enabled: true, personalization: true };
  expect(chooseSuggestion(disabled, threeFailures, [rule], now)).toBeNull();
  expect(
    chooseSuggestion({ ...on, enabled: false }, threeFailures, [rule], now),
  ).toBeNull();
  expect(chooseSuggestion(null, threeFailures, [rule], now)).toBeNull();
  expect(chooseSuggestion(on, threeFailures, [], now)).toBeNull();
  expect(chooseSuggestion(on, threeFailures, [rule], now)).toEqual(rule);
});

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}
function advisor(storage = memory()) {
  const made = createAdvisor({ storage: () => storage, now: () => now });
  made.start([rule]);
  return made;
}
const shown = event(3, {
  kind: "suggestion",
  action: "suggestion_shown",
  rule: rule.id,
  ruleVersion: 2,
  at: new Date(START + 2500).toISOString(),
});

it("aparece al tercer fallo y avisa una sola vez", () => {
  const a = advisor();
  const changed = vi.fn();
  a.subscribe(changed);
  threeFailures.forEach(a.observe);
  expect(a.offer()).toEqual(rule);
  expect(changed).toHaveBeenCalledTimes(1);
  expect([a.claim(), a.claim()]).toEqual([true, false]);
});

it("cerrada no vuelve en esa sesión, ni al recargar", () => {
  const storage = memory();
  const a = advisor(storage);
  threeFailures.forEach(a.observe);
  a.observe(shown);
  a.close();
  a.observe(step(4, "voice_failed"));
  expect(a.offer()).toBeNull();
  const reloaded = advisor(storage);
  reloaded.observe(step(5, "voice_failed"));
  expect(reloaded.offer()).toBeNull();
});

it("desaparece si la persona lo consigue o empieza otra sesión", () => {
  for (const next of [
    step(4, "save_success"),
    step(4, "add_open", { sessionId: uuid(77) }),
  ]) {
    const a = advisor();
    threeFailures.forEach(a.observe);
    a.observe(next);
    expect(a.offer()).toBeNull();
  }
});

it("perder la configuración devuelve la interfaz habitual", () => {
  const a = advisor();
  threeFailures.forEach(a.observe);
  a.start([]);
  expect(a.offer()).toBeNull();
  a.start([rule]);
  threeFailures.forEach(a.observe);
  a.stop();
  expect(a.offer()).toBeNull();
  a.observe(step(6, "voice_failed"));
  expect(a.offer()).toBeNull();
});

it("solo recuerda resultados, no clics", () => {
  const storage = memory();
  const a = advisor(storage);
  a.observe(event(0));
  a.observe(step(1, "voice_failed"));
  const saved = JSON.parse(storage.getItem("monai:analytics-history")!);
  expect(saved.map((e: { action: string }) => e.action)).toEqual([
    "voice_failed",
  ]);
});

it("recargar las reglas solo retira una oferta que ya no está vigente", () => {
  const a = advisor();
  threeFailures.forEach(a.observe);
  a.start([{ ...rule }]);
  expect(a.offer()).toEqual(rule);
  a.start([{ ...rule, version: 3 }]);
  expect(a.offer()).toBeNull();
});
