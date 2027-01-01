import { readCents, exactRate, mergeWords } from "../src/lib/ai/tinyasr.ts";
import { loadPack, hasPack, installPack } from "../src/lib/ai/tinyasr-cache.ts";
import { speechModel } from "../src/lib/ai/models.ts";

const output = document.querySelector("#output");
async function tiny(file) {
  const ctx = new OfflineAudioContext(1, 16000, 16000);
  const pcm = (
    await ctx.decodeAudioData(await file.arrayBuffer())
  ).getChannelData(0);
  const pack = await loadPack();
  const worker = new Worker("/tinyasr/worker.js");
  try {
    return await new Promise((resolve, reject) => {
      const state = { fixed: [], pending: [] };
      let end, first, start;
      const timeout = setTimeout(() => reject(Error("timeout")), 60000);
      worker.onerror = reject;
      worker.onmessage = ({ data }) => {
        if (data.error) return reject(Error(data.error));
        if (data.ready) {
          start = performance.now();
          let i = 0;
          const send = () => {
            if (i >= pcm.length) {
              end = performance.now();
              worker.postMessage({ finish: true });
              return;
            }
            worker.postMessage(pcm.slice(i, i + 1600));
            i += 1600;
            setTimeout(send, 100);
          };
          send();
          return;
        }
        const text = mergeWords(state, data.events);
        if (data.final) {
          clearTimeout(timeout);
          resolve({ text, ms: performance.now() - end, first });
        } else if (text && first === undefined)
          first = performance.now() - start;
      };
      worker.postMessage(pack, [pack.wasm, pack.model.buffer, pack.vad.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
async function whisper(file) {
  const model = await speechModel.get();
  const start = performance.now();
  const { text } = await model.transcribe(file, { language: "es" });
  return { text, ms: performance.now() - start };
}
async function run(engine) {
  const files = Array.from(document.querySelector("#files").files);
  const rows = JSON.parse(
    await files.find((f) => f.name.endsWith(".json")).text(),
  );
  if (
    !rows.length ||
    rows.some(
      (r) =>
        !files.some((f) => f.name === r.file) ||
        (r.cents !== null && !Number.isSafeInteger(r.cents)),
    )
  )
    throw Error("Referencias inválidas");
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
  output.textContent = "Cargando…";
  if (engine === tiny && !(await hasPack()))
    await installPack(new AbortController().signal);
  const actual = [],
    expected = [],
    times = [],
    firsts = [],
    misses = [];
  let controls = 0,
    ambiguous = 0,
    errors = 0;
  for (const [index, row] of rows.entries()) {
    output.textContent = index + 1 + " / " + rows.length;
    let amount = null;
    try {
      const r = await engine(files.find((f) => f.name === row.file));
      amount = readCents(r.text);
      times.push(r.ms);
      if (r.first !== undefined) firsts.push(r.first);
    } catch {
      errors++;
    }
    if (row.cents === null) {
      controls++;
      if (amount !== null) ambiguous++;
    } else {
      actual.push(amount);
      expected.push(row.cents);
      if (amount !== row.cents) misses.push(index + 1);
    }
  }
  const p95 = (a) =>
    a.sort((a, b) => a - b)[Math.ceil(a.length * 0.95) - 1] ?? null;
  const result = {
    engine: engine.name,
    total: rows.length,
    errors,
    controls,
    controlsWithAmount: ambiguous,
    exactRate: expected.length ? exactRate(actual, expected) : null,
    misses,
    p95FinalMs: p95(times),
    p95FirstMs: p95(firsts),
  };
  output.textContent = JSON.stringify(result, null, 2);
  const a = document.createElement("a");
  a.download = engine.name + ".json";
  a.href = URL.createObjectURL(
    new Blob([output.textContent], { type: "application/json" }),
  );
  a.textContent = "Descargar resultados";
  document.body.append(a);
}
for (const engine of [tiny, whisper])
  document.getElementById(engine.name).onclick = () =>
    run(engine).catch((e) => (output.textContent = String(e)));
