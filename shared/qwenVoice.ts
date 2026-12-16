export const QWEN_VOICE_MODEL = 'qwen3.8-omni-flash-realtime';
export const QWEN_VOICE_REGION = 'Singapore';
export const QWEN_SAMPLE_RATE = 24000;
export const QWEN_WAV_MAX_BYTES = 3 * 1024 * 1024;

export type QwenVoiceBinding = {
  voice: string;
  name: string;
  model: typeof QWEN_VOICE_MODEL;
  region: typeof QWEN_VOICE_REGION;
  proof: string;
};

export function qwenVoiceStorageKey(personaId?: string) {
  return `native-voice:qwen:${personaId || 'super-agent'}`;
}
