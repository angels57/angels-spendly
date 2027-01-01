import { expect, it, vi, afterEach } from "vitest";
import { speechModel } from "./models";
const load = vi.hoisted(() => vi.fn());
vi.mock("runonweb/stt", () => ({
  SpeechToText: class {
    device = "wasm";
    load = load;
  },
}));
afterEach(() => {
  speechModel.reset();
  vi.unstubAllGlobals();
  load.mockReset();
});
it("Whisper comparte la carga y reutiliza la instancia", async () => {
  const persist = vi.fn(async () => true);
  vi.stubGlobal("navigator", { storage: { persist } });
  const [a, b] = await Promise.all([speechModel.get(), speechModel.get()]);
  expect(a).toBe(b);
  expect(await speechModel.get()).toBe(a);
  expect(load).toHaveBeenCalledTimes(1);
  expect(persist).toHaveBeenCalledTimes(1);
});
it("permite reintentar una carga interrumpida", async () => {
  load.mockRejectedValueOnce(Error("offline"));
  await expect(speechModel.get()).rejects.toThrow("offline");
  await speechModel.get();
  expect(load).toHaveBeenCalledTimes(2);
});
