export const GROK_VOICE_CONSOLE = 'https://console.x.ai/team/default/voice/voice-library';
export const GROK_REALTIME_URL = 'wss://api.x.ai/v1/realtime?model=grok-voice-latest';
export const GROK_PCM_RATE = 24000;

export function grokVoiceId(value: unknown) {
  const id = typeof value === 'string' ? value.trim() : '';
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? id : '';
}

export function grokVoiceStorageKey(personaId?: string) {
  return `native-voice:grok:${personaId || 'super-agent'}`;
}
