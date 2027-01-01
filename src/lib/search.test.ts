import { expect, it } from "vitest";
import { accentPattern } from "./search";

const finds = (q: string, note: string) =>
  new RegExp(accentPattern(q), "iu").test(note);
it("ignores accents and case in both directions", () => {
  expect(finds("cafe", "Café con leche")).toBe(true);
  expect(finds("CAFÉ", "cafe")).toBe(true);
  expect(finds("nono", "Ñoño")).toBe(true);
  expect(finds("te", "Taxi")).toBe(false);
});
it("treats symbols as plain text", () => {
  expect(finds("50% (a*b)", "Pago 50% (a*b)")).toBe(true);
  expect(finds("a.c", "abc")).toBe(false);
  expect(finds(".*", "abc")).toBe(false);
});
