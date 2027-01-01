import type { DictationLog } from "./dictation";
import { installPack, loadPack } from "./tinyasr-cache";
import { mergeWords, type Update } from "./tinyasr";

export function onceStop(close: () => void) {
  let done = false;
  return () => {
    if (!done) {
      done = true;
      close();
    }
  };
}
export function startCapture(
  log: DictationLog,
  signal: AbortSignal,
  onStart: (stop: () => void) => void,
  onPartial: (s: string) => void,
  onDownload: (busy: boolean) => void,
) {
  const context = new AudioContext({ sampleRate: 16000 });
  return new Promise<string>((resolve, reject) => {
    let stream: MediaStream | undefined,
      worker: Worker | undefined,
      node: AudioWorkletNode | undefined;
    let timer = window.setTimeout(() => fail(Error("Timeout")), 30000);
    let closed = false,
      finishing = false;
    const state = { fixed: [], pending: [] };
    function release() {
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = undefined;
      node?.disconnect();
      node = undefined;
      if (context.state !== "closed") void context.close().catch(() => {});
    }
    function cleanup() {
      closed = true;
      release();
      worker?.terminate();
      signal.removeEventListener("abort", abort);
    }
    function fail(e: unknown) {
      cleanup();
      reject(e);
    }
    function abort() {
      fail(new DOMException("Cancelled", "AbortError"));
    }
    signal.addEventListener("abort", abort, { once: true });
    const stop = onceStop(() => {
      if (closed) return;
      finishing = true;
      log.mark("stop");
      release();
      timer = window.setTimeout(() => fail(Error("Finish timeout")), 15000);
      worker?.postMessage({ finish: true });
    });
    async function start() {
      signal.throwIfAborted();
      await context.resume();
      if (closed) return;
      clearTimeout(timer);
      await installPack(signal, () => {
        log.mark("download");
        onDownload(true);
      });
      if (closed) return;
      onDownload(false);
      timer = window.setTimeout(() => fail(Error("Timeout")), 30000);
      if (context.sampleRate !== 16000) throw Error("Unsupported sample rate");
      const [pack] = await Promise.all([
        loadPack(),
        context.audioWorklet.addModule("/tinyasr/capture.js"),
      ]);
      if (closed) return;
      log.mark("model-loaded");
      worker = new Worker("/tinyasr/worker.js");
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (closed) return;
        if (data.error) return fail(Error(data.error));
        if (data.ready) {
          log.mark("worker-ready");
          void record().catch(fail);
          return;
        }
        const events: Update[] = data.events;
        const text = mergeWords(state, events);
        for (const event of events) {
          if (event.type === "eou") log.mark("eou");
          else if (event.type === "commit" || event.type === "replace")
            log.mark(event.type, text);
        }
        if (data.final) {
          cleanup();
          resolve(text);
          return;
        }
        if (text) {
          if (
            events.some(
              (e) => e.type === "partial" && (e.open.length || e.tail.length),
            )
          )
            log.mark("partial", text);
          onPartial(text);
        }
        if (text && events.some((e) => e.type === "eou")) {
          log.mark("end-of-speech");
          stop();
        }
      };
      worker.postMessage(pack, [pack.wasm, pack.model.buffer, pack.vad.buffer]);
    }
    async function record() {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (closed) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = mic;
      node = new AudioWorkletNode(context, "tiny-capture", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
      node.onprocessorerror = fail;
      node.port.onmessage = ({ data }) => {
        if (!closed && !finishing) {
          log.chunk(data);
          worker?.postMessage(data, [data.buffer]);
        }
      };
      context
        .createMediaStreamSource(stream)
        .connect(node)
        .connect(context.destination);
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        log.mark("time-limit");
        stop();
      }, 15000);
      log.mark("recording");
      onStart(() => {
        log.mark("manual-stop");
        stop();
      });
    }
    void start().catch(fail);
  });
}
