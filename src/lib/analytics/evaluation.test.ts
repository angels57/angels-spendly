import { expect, it } from "vitest";
import { difference, evaluateTrial, sampleSize } from "./evaluation";

const trial = (a: number, b: number, exposed = 500, sample = 400) => ({
  sample,
  a: { exposed, saved: a },
  b: { exposed, saved: b },
});

it("la muestra sale de la tasa base, el efecto, alfa 0,05 y potencia 80 %", () => {
  // Valores de referencia de tablas de dos proporciones.
  expect(sampleSize(0.5, 0.1)).toBe(388);
  expect(sampleSize(0.2, 0.05)).toBe(1094);
  expect(sampleSize(0.95, 0.1)).toBeNull();
  expect(sampleSize(0.5, 0)).toBeNull();
});

it("sin muestra suficiente en ambos grupos no hay conclusión", () => {
  const underpowered = trial(10, 90, 100);
  expect(evaluateTrial(underpowered)).toBe("inconclusive");
  expect(
    evaluateTrial({ ...trial(200, 300), a: { exposed: 399, saved: 100 } }),
  ).toBe("inconclusive");
  expect(evaluateTrial({ ...trial(0, 0, 0), sample: 0 })).toBe("inconclusive");
});

it("recomienda solo una diferencia significativa", () => {
  expect(evaluateTrial(trial(200, 260))).toBe("B");
  expect(evaluateTrial(trial(260, 200))).toBe("A");
  expect(evaluateTrial(trial(250, 250))).toBe("tie");
  expect(evaluateTrial(trial(250, 260))).toBe("tie");
});

it("da el intervalo del 95 %", () => {
  const { value, low, high } = difference(trial(200, 260))!;
  expect(value).toBeCloseTo(0.12);
  expect(low).toBeCloseTo(0.0585, 3);
  expect(high).toBeCloseTo(0.1815, 3);
  expect(difference(trial(0, 0, 0))).toBeNull();
});
