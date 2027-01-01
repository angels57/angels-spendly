import { expect, it } from "vitest";
import {
  advance,
  claimSession,
  newSession,
  type SessionState,
  type Signal,
} from "./session";

const MIN = 60_000;
function run(...steps: [number, Signal][]) {
  const emitted: SessionState["emit"] = [];
  let state = newSession(0);
  for (const [at, signal] of steps) {
    state = advance(state, signal, at);
    emitted.push(...state.emit);
  }
  return { state, emitted };
}
const view = (route: "/" | "/plan", fresh = false): Signal => ({
  type: "view",
  route,
  fresh,
});
const kinds = (emitted: SessionState["emit"]) => emitted.map((e) => e.kind);

function resumeAfterHiddenMinutes(minutes: number) {
  const { emitted } = run(
    [0, view("/")],
    [10_000, { type: "hide" }],
    [10_000 + minutes * MIN, { type: "show" }],
    [10_000 + minutes * MIN, { type: "hide" }],
  );
  const after = emitted.slice(2);
  return {
    newSession: after.some((e) => e.sessionId !== emitted[0].sessionId),
    hiddenActiveMs: after.reduce((sum, e) => sum + (e.activeMs ?? 0), 0),
    visits: kinds(emitted).filter((k) => k === "page_view").length,
  };
}

it("el segundo plano no suma tiempo ni crea visitas falsas", () => {
  expect(resumeAfterHiddenMinutes(29)).toEqual({
    newSession: false,
    hiddenActiveMs: 0,
    visits: 1,
  });
  for (const minutes of [30, 31])
    expect(resumeAfterHiddenMinutes(minutes)).toEqual({
      newSession: true,
      hiddenActiveMs: 0,
      visits: 2,
    });
});

it("suma solo los intervalos visibles de cada visita", () => {
  const { emitted } = run(
    [0, view("/")],
    [5_000, { type: "hide" }],
    [60_000, { type: "show" }],
    [63_000, view("/plan")],
  );
  expect(emitted.map((e) => [e.kind, e.route, e.activeMs])).toEqual([
    ["page_view", "/", undefined],
    ["active_time", "/", 5_000],
    ["active_time", "/", 3_000],
    ["page_view", "/plan", undefined],
  ]);
  expect(emitted.map((e) => e.seq)).toEqual([0, 1, 2, 3]);
});

it("volver atrás y recargar crean visitas, cambiar de idioma no", () => {
  const { emitted } = run(
    [0, view("/")],
    [0, view("/plan")],
    [0, view("/plan")],
    [0, view("/")],
    [0, view("/", true)],
  );
  expect(emitted.map((e) => e.route)).toEqual(["/", "/plan", "/", "/"]);
  expect(new Set(emitted.map((e) => e.viewId)).size).toBe(4);
});

it("una página fuera del catálogo no se registra", () => {
  const { emitted, state } = run(
    [0, view("/")],
    [1_000, { type: "view", route: null }],
    [9_000, view("/plan")],
  );
  expect(emitted.map((e) => [e.route, e.activeMs])).toEqual([
    ["/", undefined],
    ["/", 1_000],
    ["/plan", undefined],
  ]);
  expect(state.route).toBe("/plan");
});

it("la inactividad visible cierra la sesión en su última actividad", () => {
  const { emitted } = run(
    [0, view("/")],
    [2_000, { type: "activity" }],
    [45 * MIN, { type: "activity" }],
  );
  expect(emitted.map((e) => [e.kind, e.at, e.activeMs])).toEqual([
    ["page_view", 0, undefined],
    ["active_time", 2_000, 2_000],
    ["page_view", 45 * MIN, undefined],
  ]);
  expect(emitted[2]).toMatchObject({ seq: 0 });
});

it("una pestaña duplicada recibe otra sesión", async () => {
  const name = "claim-" + Math.random();
  const first = await claimSession(() => "s1", { name, waitMs: 20 });
  expect(first.mine).toBe(true);
  const copy = await claimSession(() => "s1", { name, waitMs: 200 });
  expect(copy.mine).toBe(false);
  const other = await claimSession(() => "s2", { name, waitMs: 20 });
  expect(other.mine).toBe(true);
  for (const claim of [first, copy, other]) claim.release();
});

it("un equipo suspendido con la app a la vista no suma esas horas", () => {
  const { emitted } = run(
    [0, view("/")],
    [60_000, { type: "activity" }],
    [10 * 60 * MIN, { type: "hide" }],
  );
  expect(emitted.at(-1)).toMatchObject({
    kind: "active_time",
    activeMs: 60_000,
    at: 60_000,
  });
});
