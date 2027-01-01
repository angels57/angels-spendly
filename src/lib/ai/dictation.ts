import Dexie, { type Table } from "dexie";
import { cleanTranscript } from "./transcript";
import { parseExpense } from "../parser";
import type { Locale } from "@/i18n/config";

type Item = { ms: number; event: string; text?: string };
export type Dictation = {
  id: string;
  owner: string;
  created: number;
  model: string;
  engine: "TinyASR" | "Whisper";
  locale: Locale;
  audio: Blob;
  durationMs: number;
  firstMs?: number;
  elapsedMs: number;
  events: Item[];
  raw: string;
  clean: string;
  amountCents: number | null;
  error?: string;
  confirmed?: {
    text: string;
    amountCents: number;
    currency: string;
    at: number;
  };
};
const db = new Dexie("monai-dictation");
db.version(1).stores({ entries: "id,owner,[owner+created]" });
const entries: Table<Dictation, string> = db.table("entries");
export function historyFor(owner: string) {
  return entries
    .where("[owner+created]")
    .between([owner, 0], [owner, Infinity])
    .reverse();
}
export function removeDictation(owner: string, id?: string) {
  const query = entries.where("owner").equals(owner);
  return (id ? query.filter((r) => r.id === id) : query).delete();
}
export function confirmDictation(
  owner: string,
  id: string,
  text: string,
  amountCents: number,
  currency: string,
) {
  return entries
    .where("owner")
    .equals(owner)
    .filter((r) => r.id === id)
    .modify({ confirmed: { text, amountCents, currency, at: Date.now() } });
}

export function wav(blocks: Float32Array[]) {
  const samples = blocks.reduce((n, b) => n + b.length, 0);
  const data = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(data);
  const label = (pos: number, s: string) =>
    new Uint8Array(data, pos, s.length).set(new TextEncoder().encode(s));
  label(0, "RIFF");
  view.setUint32(4, data.byteLength - 8, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, samples * 2, true);
  let offset = 44;
  for (const block of blocks)
    for (const x of block) {
      view.setInt16(
        offset,
        Math.round(Math.max(-1, Math.min(x, 1)) * 32767),
        true,
      );
      offset += 2;
    }
  return new Blob([data], { type: "audio/wav" });
}

export class DictationLog {
  readonly id = crypto.randomUUID();
  private created = Date.now();
  private start = performance.now();
  private events: Item[] = [];
  private blocks: Float32Array[] = [];
  private firstMs?: number;
  private started?: number;
  private stopped?: number;
  private audio?: Blob;
  constructor(
    private owner: string,
    private engine: Dictation["engine"],
    private locale: Locale,
  ) {}
  mark(event: string, text?: string) {
    const ms = Math.round(performance.now() - this.start);
    if (event === "recording") this.started = ms;
    if (event === "stop") this.stopped = ms;
    if (event === "partial" && text) this.firstMs ??= ms - (this.started ?? 0);
    this.events.push({ ms, event, text });
  }
  chunk(data: Float32Array) {
    this.blocks.push(data.slice());
  }
  attach(audio: Blob) {
    this.audio = audio;
  }
  async save(raw: string, error?: string) {
    if (!this.audio && !this.blocks.length) return;
    this.mark(error ? "error" : "final", error ?? raw);
    const audio = this.audio ?? wav(this.blocks);
    const clean = cleanTranscript(raw, this.locale);
    const durationMs = this.audio
      ? (this.stopped ?? this.events.at(-1)!.ms) - (this.started ?? 0)
      : (audio.size - 44) / 32;
    const row: Dictation = {
      id: this.id,
      owner: this.owner,
      engine: this.engine,
      model:
        this.engine === "TinyASR"
          ? "en-es-it-pt@388ffb2"
          : "onnx-community/whisper-base:q8",
      locale: this.locale,
      created: this.created,
      audio,
      durationMs,
      events: this.events,
      firstMs: this.firstMs,
      elapsedMs: this.events.at(-1)!.ms,
      raw,
      clean,
      error,
      amountCents: clean
        ? parseExpense(clean, [], new Date(this.created)).amountCents
        : null,
    };
    await db.transaction("rw", entries, async () => {
      await entries.put(row);
      const old = await historyFor(this.owner).offset(100).primaryKeys();
      if (old.length) await entries.bulkDelete(old);
    });
  }
}
