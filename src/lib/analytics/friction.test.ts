import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  classifyError,
  createCooldown,
  createRage,
  watchResponse,
} from "./friction";

const click = (at: number, change = {}) => ({
  action: "nav_home" as const,
  viewId: "v",
  at,
  ...change,
});
const detect = (times: number[], change = {}) => {
  const rage = createRage();
  return times
    .filter((at) => rage(click(at, change)))
    .map(() => "rage_click" as const);
};

it("cinco clics en tres segundos son una señal", () => {
  expect(detect([0, 400, 800, 1200, 3000])).toEqual(["rage_click"]);
  expect(detect([0, 400, 800, 1200])).toEqual([]);
  expect(detect([0, 400, 800, 1200, 3001])).toEqual([]);
});

it("una ráfaga larga cuenta una vez cada 10 s", () => {
  const burst = Array.from({ length: 20 }, (_, i) => i * 100);
  expect(detect(burst)).toEqual(["rage_click"]);
  expect(detect([...burst, ...burst.map((t) => t + 11_000)])).toHaveLength(2);
});

it("no mezcla acciones ni visitas, ni cuenta fondos o controles de repetición", () => {
  const rage = createRage();
  const mixed = [0, 1, 2, 3, 4, 5].map((i) =>
    rage(click(i * 100, { viewId: i % 2 ? "a" : "b" })),
  );
  expect(mixed).not.toContain(true);
  for (const action of ["other", "nav_toggle"])
    expect(detect([0, 1, 2, 3, 4], { action })).toEqual([]);
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("un control sin respuesta en 2 s es un clic muerto", () => {
  const dead = vi.fn();
  const stop = vi.fn();
  watchResponse(() => stop, dead);
  vi.advanceTimersByTime(1_999);
  expect(dead).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(dead).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});

it("una carga lenta reconocida no es un clic muerto", () => {
  const dead = vi.fn();
  let respond = () => {};
  watchResponse((responded) => {
    respond = responded;
    return () => {};
  }, dead);
  vi.advanceTimersByTime(300);
  respond(); // aparece el indicador de carga
  vi.advanceTimersByTime(60_000);
  expect(dead).not.toHaveBeenCalled();
});

it("los errores se reducen a un código, sin su texto", () => {
  const secret = "pagué 500 a Ana";
  const chunk = Object.assign(new Error(secret), { name: "ChunkLoadError" });
  expect(classifyError(new Error(secret))).toBe("error_script");
  expect(classifyError(chunk)).toBe("error_chunk");
  expect(classifyError(new TypeError("Failed to fetch"))).toBe("error_network");
  expect(classifyError(secret)).toBe("error_unknown");
  expect(classifyError(new DOMException("x", "AbortError"))).toBeNull();
});

it("un error repetido se informa una vez cada 10 s", () => {
  const ready = createCooldown();
  expect([0, 1, 9_999, 10_000].map((t) => ready("a", t))).toEqual([
    true,
    false,
    false,
    true,
  ]);
  expect(ready("b", 1)).toBe(true);
});
