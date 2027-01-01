import { parseExpense } from "../parser";
import { cleanTranscript } from "./transcript";

export function readCents(text: string) {
  return parseExpense(
    cleanTranscript(text, "es"),
    [],
    new Date(2026, 9, 25, 12),
  ).amountCents;
}
export function exactRate(actual: (number | null)[], expected: number[]) {
  if (!expected.length || actual.length !== expected.length)
    throw new Error("Invalid sample");
  return actual.filter((v, i) => v === expected[i]).length / expected.length;
}
export function selectSpeech(locale: string, pilot: boolean, opted: boolean) {
  return locale === "es" && pilot && opted ? "tinyasr" : "whisper";
}
export { mergeWords, type Update } from "./tinyasr-events";
