// Web Audio render thread. Convert only the isolated reply bus to 40 ms
// packets of mono 16 kHz signed little-endian PCM, including quiet endings.
class AvatarReplies extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new DataView(new ArrayBuffer(1280));
    this.phase = this.sum = this.samples = this.position = this.peak = 0;
    this.generation = 0;
    this.port.onmessage = () => {
      this.generation++;
      this.position = this.peak = this.phase = this.sum = this.samples = 0;
    };
  }
  process(inputs) {
    const channel = inputs[0][0];
    for (let i = 0; i < (channel?.length ?? 128); i++) {
      this.sum += channel?.[i] ?? 0;
      this.samples++;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const v = Math.max(-1, Math.min(1, this.sum / this.samples));
      this.peak = Math.max(this.peak, Math.abs(v));
      this.sum = this.samples = 0;
      this.chunk.setInt16(this.position, Math.round(v * 32767), true);
      this.position += 2;
      if (this.position === this.chunk.byteLength) {
        this.port.postMessage({ bytes: this.chunk.buffer, peak: this.peak, generation: this.generation });
        this.position = this.peak = 0;
      }
    }
    return true;
  }
}
registerProcessor('studio-avatar-replies', AvatarReplies);
