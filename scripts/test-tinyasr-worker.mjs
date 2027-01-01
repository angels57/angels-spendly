import { mergeWords } from "../src/lib/ai/tinyasr-events.ts";
const state = { fixed: [], pending: [] };
let live = "",
  firstMs = null,
  offset = 0;
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const read = (file) => readFileSync("public/tinyasr/" + file);
let partials = 0,
  words = [],
  ready = false,
  final = false;
globalThis.self = {
  postMessage(data) {
    if (data.error) throw Error(data.error);
    if (data.ready) {
      ready = true;
      return;
    }
    live = mergeWords(state, data.events);
    if (!data.final && live) firstMs ??= offset / 16;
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
    final = !!data.final;
  },
};
await import("../public/tinyasr/worker.js");
const send = (data) => self.onmessage({ data });
send({
  wasm: read("tinyasr.wasm"),
  model: gunzipSync(read("en-es-it-pt.tzf.gz")),
  vad: gunzipSync(read("silero_vad.onnx.gz")),
});
assert(ready);
const pcm = process.argv[2]
  ? new Float32Array(Uint8Array.from(readFileSync(process.argv[2])).buffer)
  : new Float32Array(32000);
for (let i = 0; i < Math.min(pcm.length, 240000); i += 320) {
  offset = i + 320;
  send(pcm.slice(i, i + 320));
}
send({ finish: true });
console.log({
  partials,
  words: words.length,
  final,
  firstPartialAudioMs: firstMs,
  finalChars: live.length,
});
assert(final);
if (process.argv[2])
  assert(
    partials > 0 && words.length > 0 && live.length > 0 && firstMs !== null,
  );
else assert.equal(words.length, 0);
