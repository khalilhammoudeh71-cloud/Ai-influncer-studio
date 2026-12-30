export class HeadAudio extends AudioWorkletNode {
  constructor(context: AudioContext, options: { visemeMinMs: number; visemeRampMs: number });
  onvalue: (name: string, value: number) => void;
  loadModel(url: string): Promise<void>;
  update(ms: number): void;
  stop(): void;
}
