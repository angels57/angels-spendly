import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import {
  DictationLog,
  confirmDictation,
  historyFor,
  removeDictation,
  wav,
} from "./dictation";
it("crea WAV mono de 16 kHz con los bloques previos a la transferencia", async () => {
  const block = new Float32Array([1, -1, 0]);
  const data = new DataView(await wav([block]).arrayBuffer());
  expect(data.byteLength).toBe(50);
  expect(data.getUint32(24, true)).toBe(16000);
  expect(data.getInt16(44, true)).toBe(32767);
  expect(data.getInt16(46, true)).toBe(-32767);
});
it("conserva audio, parciales y corrección solo en la cuenta de origen", async () => {
  const log = new DictationLog("ana", "TinyASR", "es");
  log.mark("recording");
  const block = new Float32Array(320);
  log.chunk(block);
  structuredClone(block, { transfer: [block.buffer] });
  log.mark("partial", "café");
  log.mark("stop");
  await log.save("Café tres mil.");
  expect(await historyFor("otro").count()).toBe(0);
  expect(await removeDictation("otro", log.id)).toBe(0);
  expect(await confirmDictation("otro", log.id, "x", 10, "COP")).toBe(0);
  expect(
    await confirmDictation("ana", log.id, "Café 4000", 400000, "COP"),
  ).toBe(1);
  const item = await historyFor("ana").first();
  expect(item).toMatchObject({
    raw: "Café tres mil.",
    clean: "Café 3000",
    amountCents: 300000,
    durationMs: 20,
    confirmed: { text: "Café 4000", amountCents: 400000 },
  });
  expect(item?.events.map((e) => e.event)).toEqual([
    "recording",
    "partial",
    "stop",
    "final",
  ]);
  expect(item?.audio.size).toBe(684);
  await removeDictation("ana");
  expect(await historyFor("ana").count()).toBe(0);
});
it("guarda el audio original de Whisper si la transcripción falla", async () => {
  const log = new DictationLog("b", "Whisper", "en");
  log.attach(new Blob(["audio"], { type: "audio/webm" }));
  await log.save("", "transcription");
  expect((await historyFor("b").first())?.error).toBe("transcription");
  await removeDictation("b");
});
it("limita el historial a cien grabaciones por cuenta", async () => {
  for (let i = 0; i < 101; i++) {
    const log = new DictationLog("limit", "TinyASR", "es");
    log.chunk(new Float32Array(320));
    await log.save("");
  }
  expect(await historyFor("limit").count()).toBe(100);
  await removeDictation("limit");
}, 15000);
