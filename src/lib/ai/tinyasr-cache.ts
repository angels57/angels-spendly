import { requestModelStorage, withModelLock } from "./model-storage";
import assets from "./tinyasr-assets.json";
const name = "monai-tinyasr-es-388ffb2";
export const tinyMB = Math.ceil(assets.reduce((n, a) => n + a.size, 0) / 1e6);
async function verify(bytes: ArrayBuffer, asset: (typeof assets)[number]) {
  if (bytes.byteLength !== asset.size) throw Error("Incomplete download");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (
    Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
    asset.sha
  )
    throw Error("Invalid model");
}
export async function hasPack() {
  if (!(await caches.has(name))) return false;
  const cache = await caches.open(name);
  return (
    await Promise.all(
      assets.map(
        async (a) =>
          (await cache.match(a.url))?.headers.get("x-model-sha") === a.sha,
      ),
    )
  ).every(Boolean);
}
export function clearPack() {
  return withModelLock(name, async () => {
    await caches.delete(name);
  });
}
export function installPack(signal: AbortSignal, onDownload?: () => void) {
  return withModelLock(name, async () => {
    signal.throwIfAborted();
    requestModelStorage();
    const cache = await caches.open(name);
    let downloading = false;
    for (const asset of assets) {
      signal.throwIfAborted();
      const hit = await cache.match(asset.url);
      if (hit?.headers.get("x-model-sha") === asset.sha) continue;
      if (!downloading) {
        downloading = true;
        onDownload?.();
      }
      const response = await fetch(asset.url, { signal, cache: "no-store" });
      if (!response.ok) throw Error("Download failed");
      const data = await response.arrayBuffer();
      await verify(data, asset);
      signal.throwIfAborted();
      await cache.put(
        asset.url,
        new Response(data, { headers: { "x-model-sha": asset.sha } }),
      );
    }
    signal.throwIfAborted();
  });
}
export async function loadPack() {
  const cache = await caches.open(name);
  const [wasm, model, vad] = await Promise.all(
    assets.map(async (a) => {
      const response = await cache.match(a.url);
      if (!response) throw Error("Missing model");
      const data = await response.arrayBuffer();
      await verify(data, a);
      if (!a.url.endsWith(".gz")) return data;
      return new Response(
        new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    }),
  );
  return { wasm, model: new Uint8Array(model), vad: new Uint8Array(vad) };
}
