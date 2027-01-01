import { afterEach, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { clearPack, hasPack, installPack, loadPack } from "./tinyasr-cache";
import assets from "./tinyasr-assets.json";
import { onceStop } from "./voice-session";
function setup() {
  const entries = new Map<string, Response>();
  vi.stubGlobal("caches", {
    has: async () => entries.size > 0,
    delete: async () => entries.clear(),
    open: async () => ({
      match: async (url: string) => entries.get(url)?.clone(),
      put: async (url: string, value: Response) => entries.set(url, value),
    }),
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(readFileSync("public" + url))),
  );
  return entries;
}
afterEach(() => vi.unstubAllGlobals());
it("verifica el paquete real y lo abre sin red", async () => {
  const entries = setup();
  await installPack(new AbortController().signal);
  expect(await hasPack()).toBe(true);
  vi.stubGlobal("fetch", vi.fn());
  const pack = await loadPack();
  expect(WebAssembly.validate(pack.wasm)).toBe(true);
  expect(pack.model.length).toBeGreaterThan(1000000);
  expect(fetch).not.toHaveBeenCalled();
  entries.delete(assets[2].url);
  expect(await hasPack()).toBe(false);
  await clearPack();
  expect(entries.size).toBe(0);
}, 30000);
it("descarta una descarga corrupta", async () => {
  setup();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("corrupt")),
  );
  await expect(installPack(new AbortController().signal)).rejects.toThrow();
  expect(await hasPack()).toBe(false);
});
it("ignora un segundo cierre", () => {
  const close = vi.fn();
  const stop = onceStop(close);
  stop();
  stop();
  expect(close).toHaveBeenCalledTimes(1);
});
it("comparte la instalación y conserva el paquete tras recargar", async () => {
  const entries = setup();
  const persist = vi.fn(async () => false);
  vi.stubGlobal("navigator", { storage: { persist } });
  const signal = new AbortController().signal;
  await Promise.all([installPack(signal), installPack(signal)]);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(persist).toHaveBeenCalled();
  vi.resetModules();
  const fresh = await import("./tinyasr-cache");
  await fresh.installPack(signal);
  expect(fetch).toHaveBeenCalledTimes(3);
  entries.delete(assets[2].url);
  await fresh.installPack(signal);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch).toHaveBeenLastCalledWith(assets[2].url, expect.anything());
}, 30000);
