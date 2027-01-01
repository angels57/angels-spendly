// TinyASR single-threaded ABI, dkaraush/tinyasr 388ffb2. One session per worker.
let api, session;
function read(pointer) {
  if (!pointer) throw Error("Invalid result");
  const bytes = new Uint8Array(api.memory.buffer);
  return new TextDecoder().decode(
    bytes.subarray(pointer, bytes.indexOf(0, pointer)),
  );
}
function put(bytes) {
  const ptr = api.tinyasr_alloc(bytes.length);
  new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes);
  return ptr;
}
self.onmessage = ({ data }) => {
  try {
    if (data.wasm) {
      api = new WebAssembly.Instance(new WebAssembly.Module(data.wasm), {
        env: { now: () => performance.now() / 1000 },
      }).exports;
      const model = put(data.model),
        vad = put(data.vad),
        err = api.tinyasr_alloc(512);
      const handle = api.tinyasr_load(
        model,
        data.model.length,
        vad,
        data.vad.length,
        err,
        512,
      );
      if (!handle) throw Error(read(err));
      api.tinyasr_dealloc(model, data.model.length);
      api.tinyasr_dealloc(vad, data.vad.length);
      session = api.tinyasr_session_new(
        handle,
        put(new Uint8Array([101, 115, 0])),
        api.tinyasr_clock(),
        1,
        0,
        err,
        512,
      );
      if (!session) throw Error(read(err));
      self.postMessage({ ready: true });
    } else if (data.finish) {
      const events = JSON.parse(read(api.tinyasr_session_finish(session)));
      api.tinyasr_session_free(session);
      self.postMessage({ events, final: true });
    } else {
      const ptr = put(
        new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      );
      const events = JSON.parse(
        read(api.tinyasr_session_push(session, ptr, data.length)),
      );
      api.tinyasr_dealloc(ptr, data.byteLength);
      if (events.length) self.postMessage({ events });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
