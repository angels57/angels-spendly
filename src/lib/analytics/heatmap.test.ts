import { expect, it } from "vitest";
import { cell, createTallest, locate } from "./heatmap";

it("ubica el punto en una cuadrícula de 20 × 40", () => {
  expect(cell({ x: 100, y: 300, width: 200, height: 600 })).toEqual([10, 20]);
  expect(cell({ x: 200, y: 600, width: 200, height: 600 })).toEqual([19, 39]);
  expect(cell({ x: 0, y: 0, width: 200, height: 600 })).toEqual([0, 0]);
});

const box = (attrs: Record<string, string>, change = {}) => ({
  getAttribute: (name: string) => attrs[name] ?? null,
  scrollTop: 0,
  scrollLeft: 0,
  scrollWidth: 400,
  scrollHeight: 2000,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }),
  ...change,
});
const inner = box({});
const at = (x: number, y: number, detail = 1) =>
  ({ clientX: x, clientY: y, detail }) as MouseEvent;
const view = { innerHeight: 800, visibleHeight: 800, scale: 1, wide: false };
const find = (
  event: MouseEvent,
  path: object[],
  change: Partial<typeof view> = {},
) => locate(event, path as Element[], { ...view, ...change });

it("el mismo destino cae en la misma celda tras desplazar la pantalla", () => {
  const top = find(at(200, 700), [inner, box({ id: "app-scroll" })]);
  const scrolled = find(at(200, 100), [
    inner,
    box({ id: "app-scroll" }, { scrollTop: 600 }),
  ]);
  expect(top).toEqual({
    surface: "content",
    layout: "narrow",
    cellX: 10,
    cellY: 14,
  });
  expect(scrolled).toEqual(top);
});

it("barras y diálogos tienen su propia superficie", () => {
  for (const [attrs, surface] of [
    [{ "data-surface": "nav" }, "nav"],
    [{ "data-surface": "dock" }, "dock"],
    [{ role: "dialog" }, "dialog"],
  ] as const)
    expect(find(at(200, 400), [inner, box(attrs)])).toMatchObject({
      surface,
      cellX: 10,
      cellY: 20,
    });
});

it("al rotar cambia la variante de diseño", () => {
  expect(
    find(at(1, 1), [box({ id: "app-scroll" })], { wide: true })?.layout,
  ).toBe("wide");
});

it("sin geometría fiable no hay celda", () => {
  const scroll = box({ id: "app-scroll" });
  expect(find(at(0, 0, 0), [inner, scroll])).toBeNull(); // teclado
  expect(find(at(9, 9), [inner])).toBeNull(); // sin superficie
  expect(find(at(9, 9), [scroll], { visibleHeight: 450 })).toBeNull();
  expect(find(at(9, 9), [scroll], { scale: 2 })).toBeNull();
  expect(
    find(at(9, 9), [box({}, { scrollTop: 40 }), box({ role: "dialog" })]),
  ).toBeNull();
});

it("reconoce el teclado aunque la página se encoja con él (Android)", () => {
  const tallest = createTallest();
  expect(tallest(390, 800)).toBe(800);
  const innerHeight = tallest(390, 480);
  const scroll = box({ id: "app-scroll" });
  expect(
    find(at(9, 9), [scroll], { innerHeight, visibleHeight: 480 }),
  ).toBeNull();
  expect(tallest(800, 390)).toBe(390); // al rotar se mide de nuevo
});
