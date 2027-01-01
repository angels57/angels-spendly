class Capture extends AudioWorkletProcessor {
  block = new Float32Array(320);
  cursor = 0;
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel)
      for (const sample of channel) {
        this.block[this.cursor++] = sample;
        if (this.cursor === this.block.length) {
          this.port.postMessage(this.block, [this.block.buffer]);
          this.block = new Float32Array(320);
          this.cursor = 0;
        }
      }
    return true;
  }
}
registerProcessor("tiny-capture", Capture);
