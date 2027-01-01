import { beforeEach, expect, it, vi } from "vitest";
import { setSink } from "./capture";
import {
  createEntry,
  createJourney,
  queued,
  synced,
  type FlowSignal,
} from "./journey";

function outcomes(types: FlowSignal["type"][]) {
  const outcome = createJourney();
  return types
    .map((type) => outcome({ attempt: "a", type }))
    .filter((action) => action !== null);
}

it("un intento informa cada resultado una sola vez", () => {
  expect(outcomes(["queued", "synced", "synced"])).toEqual([
    "save_pending",
    "save_success",
  ]);
  expect(outcomes(["listen", "heard", "heard"])).toEqual([
    "voice_start",
    "voice_success",
  ]);
  expect(outcomes(["listen"])).toEqual(["voice_start"]); // cancelado
});

it("tres dictados fallidos son tres fallos, seguidos de entrada manual", () => {
  const outcome = createJourney();
  const actions = ["1", "2", "3"].flatMap((attempt) => [
    outcome({ attempt, type: "listen" }),
    outcome({ attempt, type: "unheard" }),
  ]);
  expect(actions.filter((a) => a === "voice_failed")).toHaveLength(3);
  expect(outcome({ attempt: "4", type: "typed" })).toBe("manual_start");
  expect(outcome({ attempt: "4", type: "saved" })).toBe("save_success");
});

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
  });
});

it("la sincronización solo cierra su propio guardado y su propia sesión", () => {
  const sent: unknown[] = [];
  let session: string | null = "s1";
  const restore = setSink({
    send: ({ action }, passive) => sent.push([action, !!passive]),
    session: () => session,
  });
  queued("op-1");
  queued("op-2");
  synced("op-de-otro-formulario");
  synced("op-1");
  synced("op-1");
  session = null; // venció la sesión
  synced("op-2");
  session = "s2";
  synced("op-2");
  expect(sent).toEqual([
    ["save_pending", false],
    ["save_pending", false],
    ["save_success", true],
  ]);
  restore();
});

it("sin consentimiento no deja rastro en el dispositivo", () => {
  queued("op-3");
  expect(memory.size).toBe(0);
});

it("un formulario abierto cuenta su apertura en cada sesión y tras guardar", () => {
  const sent: string[] = [];
  let session: string | null = "s1";
  const restore = setSink({
    send: ({ action }) => {
      session ??= "s2"; // actuar tras vencer empieza otra sesión
      sent.push(action);
    },
    session: () => session,
  });
  const entry = createEntry();
  entry.step("open");
  entry.step("typed");
  entry.step("typed");
  expect(sent.splice(0)).toEqual(["add_open", "manual_start"]);
  entry.reset(); // guardado: el campo conserva el foco
  entry.step("typed");
  expect(sent.splice(0)).toEqual(["add_open", "manual_start"]);
  session = null;
  entry.step("open");
  entry.step("open");
  expect(sent).toEqual(["add_open"]);
  restore();
});
