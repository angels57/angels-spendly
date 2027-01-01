import { it, expect } from "vitest";
import { readCents, exactRate, selectSpeech, mergeWords } from "./tinyasr";
it("mide COP en centavos", () => {
  expect(readCents("Almuerzo treinta y cinco mil pesos.")).toBe(3500000);
  expect(readCents("sin monto")).toBeNull();
  expect(exactRate([250000, null], [250000, 250000])).toBe(0.5);
  expect(() => exactRate([], [])).toThrow();
});
it("exige consentimiento y español", () => {
  expect(selectSpeech("en", true, true)).toBe("whisper");
  expect(selectSpeech("es", true, false)).toBe("whisper");
  expect(selectSpeech("es", false, true)).toBe("whisper");
  expect(selectSpeech("es", true, true)).toBe("tinyasr");
});
it("reemplaza parciales sin duplicarlos", () => {
  const state = { fixed: [], pending: [] };
  expect(
    mergeWords(state, [
      { type: "partial", open: [{ text: "Un" }], tail: [{ text: "café" }] },
    ]),
  ).toBe("Un café");
  expect(
    mergeWords(state, [{ type: "commit", words: [{ text: "Café" }] }]),
  ).toBe("Café");
  expect(
    mergeWords(state, [
      {
        type: "replace",
        words: [{ text: "Tinto" }, { text: ".", join: true }],
      },
    ]),
  ).toBe("Tinto.");
});
it("mantiene el parcial al recibir fin de frase y acepta el resultado final", () => {
  const state = { fixed: [], pending: [] };
  expect(
    mergeWords(state, [
      { type: "partial", open: [{ text: "Café" }], tail: [] },
      { type: "eou" },
    ]),
  ).toBe("Café");
  expect(
    mergeWords(state, [
      { type: "eou" },
      { type: "commit", words: [{ text: "Café" }] },
      { type: "partial", open: [], tail: [] },
    ]),
  ).toBe("Café");
});
