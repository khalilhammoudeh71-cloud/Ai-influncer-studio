// Isolated reply bus only. Legacy sessions use 40 ms at 16 kHz. A new
// session negotiates 20 ms at 24 kHz before connecting the reply source.
class AvatarReplies extends AudioWorkletProcessor {
  constructor() {
    super();
    this.configure(16000);
    this.generation = 0;
    this.port.onmessage = ({ data } = {}) => {
      if (data?.sampleRate === 24000) {
        this.configure(24000);
        return;
      }
      this.generation++;
      this.position = this.peak = this.phase = this.sum = 0;
    };
  }
  configure(rate) {
    this.rate = rate;
    this.chunk = new DataView(new ArrayBuffer(rate === 24000 ? 960 : 1280));
    this.phase = this.sum = this.position = this.peak = 0;
  }
  process(inputs) {
    const channel = inputs[0][0];
    for (let i = 0; i < (channel?.length ?? 128); i++) {
      // Weight fractional input samples across packet boundaries. A 44.1 kHz
      // device would otherwise alternate between averaging 1 and 2 samples.
      let remaining = this.rate;
      while (remaining > 0) {
        const span = Math.min(remaining, sampleRate - this.phase);
        this.sum += (channel?.[i] ?? 0) * span;
        this.phase += span;
        remaining -= span;
        if (this.phase < sampleRate) break;
        const v = Math.max(-1, Math.min(1, this.sum / sampleRate));
        this.phase = this.sum = 0;
        this.emitSample(v);
      }
    }
    return true;
  }
  emitSample(v) {
    this.peak = Math.max(this.peak, Math.abs(v));
    this.chunk.setInt16(this.position, Math.round(v * 32767), true);
    this.position += 2;
    if (this.position === this.chunk.byteLength) {
      this.port.postMessage({ bytes: this.chunk.buffer, peak: this.peak, generation: this.generation });
      this.position = this.peak = 0;
    }
  }
}
registerProcessor('studio-avatar-replies', AvatarReplies);
