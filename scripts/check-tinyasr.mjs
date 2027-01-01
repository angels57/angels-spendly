// Local smoke test with a supplied Spanish audio clip. No app account needed.
import { chromium, webkit } from "@playwright/test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const audio = await readFile(process.argv[2]);
const browser = await (
  process.env.BROWSER === "webkit" ? webkit : chromium
).launch();
try {
  const page = await browser.newPage();
  await page.route("**/*", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/")
      return route.fulfill({
        contentType: "text/html",
        body: "<title>TinyASR</title>",
      });
    if (path === "/sample") return route.fulfill({ body: audio });
    if (!/^\/tinyasr\/[a-z0-9._-]+$/.test(path)) return route.abort();
    await route.fulfill({ path: "public" + path });
  });
  await page.goto("http://localhost/");
  const result = await page.evaluate(async () => {
    const read = async (path) => (await fetch(path)).arrayBuffer();
    const unpack = async (name) =>
      new Uint8Array(
        await new Response(
          (await fetch("/tinyasr/" + name + ".gz")).body.pipeThrough(
            new DecompressionStream("gzip"),
          ),
        ).arrayBuffer(),
      );
    const ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule("/tinyasr/capture.js");
    const pcm = (
      await ctx.decodeAudioData(await read("/sample"))
    ).getChannelData(0);
    const worker = new Worker("/tinyasr/worker.js");
    const config = {
      wasm: await read("/tinyasr/tinyasr.wasm"),
      model: await unpack("en-es-it-pt.tzf"),
      vad: await unpack("silero_vad.onnx"),
    };
    return new Promise((resolve, reject) => {
      setTimeout(() => reject(Error("timeout")), 30000);
      let partials = 0,
        words = [];
      worker.onerror = (e) => reject(Error(e.message));
      worker.onmessage = ({ data }) => {
        if (data.error) return reject(Error(data.error));
        if (data.ready) {
          for (let i = 0; i < pcm.length; i += 1600)
            worker.postMessage(pcm.slice(i, i + 1600));
          worker.postMessage({ finish: true });
          return;
        }
        for (const e of data.events) {
          if (
            e.type === "partial" &&
            !data.final &&
            (e.open.length || e.tail.length)
          )
            partials++;
          if (e.type === "commit") words.push(...e.words);
          if (e.type === "replace") words = e.words;
        }
        if (data.final) resolve({ partials, words: words.length });
      };
      worker.postMessage(config);
    });
  });
  console.log(result);
  assert(result.partials > 0 && result.words > 0);
} finally {
  await browser.close();
}
