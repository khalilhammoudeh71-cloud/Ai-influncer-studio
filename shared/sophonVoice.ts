export const SOPHON_VOICE_MODEL = 'sophon-realtime-tag';
export const SOPHON_RELAY_PATH = '/api/native-voice/sophon/socket';
export const SOPHON_TICKET_PREFIX = 'studio-sophon.';
export type SophonVoiceBinding = {
  voice: string;
  name: string;
  model: typeof SOPHON_VOICE_MODEL;
  status: 'processing' | 'ready' | 'failed';
  proof: string;
};
export function sophonVoiceStorageKey(personaId?: string) {
  return `native-voice:sophon:${personaId || 'super-agent'}`;
}
