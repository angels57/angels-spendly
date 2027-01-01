import { expect, it } from "vitest";
import { batch, canonicalRoute } from "./schema";

const valid = {
  v: 1,
  id: "00000000-0000-4000-8000-000000000001",
  sessionId: "00000000-0000-4000-8000-000000000002",
  viewId: "00000000-0000-4000-8000-000000000003",
  seq: 0,
  at: "2027-01-01T12:00:00.000Z",
  route: "/plan",
  kind: "click",
  action: "add_open",
  release: "1.9.0",
  locale: "es",
  device: "mobile",
};
const ok = (event: object, n = 1) =>
  batch.safeParse({ events: Array(n).fill(event) }).success;

it("acepta un evento del contrato y rechaza contenido financiero", () => {
  expect(ok(valid)).toBe(true);
  expect(ok({ ...valid, amount: 500 })).toBe(false);
  expect(batch.safeParse({ events: [valid], user: "x" }).success).toBe(false);
});

it("limita el lote a entre 1 y 20 eventos", () => {
  expect(ok(valid, 0)).toBe(false);
  expect(ok(valid, 20)).toBe(true);
  expect(ok(valid, 21)).toBe(false);
});

it.each([
  ["UUID inválido", { id: "1" }],
  ["acción libre", { action: "pagué 500 a Ana" }],
  ["acción de otro tipo", { action: "save_success" }],
  ["URL con consulta", { route: "/transactions?q=ana" }],
  ["ruta administrativa", { route: "/admin/analytics" }],
  ["hora local", { at: "2027-01-01T12:00:00-05:00" }],
  ["secuencia negativa", { seq: -1 }],
  ["versión libre", { release: "mi versión" }],
])("rechaza %s", (_, change) => {
  expect(ok({ ...valid, ...change })).toBe(false);
});

it("la ruta canónica no lleva idioma, consulta ni identificadores", () => {
  expect(canonicalRoute("/es/plan")).toBe("/plan");
  expect(canonicalRoute("/en/plan")).toBe("/plan");
  expect(canonicalRoute("/es")).toBe("/");
  expect(canonicalRoute("/es/")).toBe("/");
  for (const path of [
    "/es/login",
    "/es/admin/analytics",
    "/es/plan?x=1",
    "/es/transactions/123",
    "/es/offline",
  ])
    expect(canonicalRoute(path)).toBeNull();
});

it("cada extensión pertenece a un solo tipo de evento", () => {
  const view = { ...valid, kind: "page_view", action: "view" };
  const time = { ...valid, kind: "active_time", action: "active" };
  expect(ok(view)).toBe(true);
  expect(ok({ ...view, activeMs: 5 })).toBe(false);
  expect(ok({ ...time, activeMs: 5 })).toBe(true);
  expect(ok(time)).toBe(false);
  expect(ok({ ...time, activeMs: -1 })).toBe(false);
  const signal = { ...valid, kind: "signal", action: "rage_click" };
  expect(ok({ ...signal, target: "nav_home" })).toBe(true);
  expect(ok({ ...signal, target: "Ana" })).toBe(false);
  expect(ok({ ...signal, message: "x" })).toBe(false);
  expect(
    ok({ ...valid, cellX: 19, cellY: 39, surface: "nav", layout: "wide" }),
  ).toBe(true);
  expect(ok({ ...valid, cellX: 20 })).toBe(false);
});
