import type { NativeProvider } from '../../shared/nativeVoice';
import { getAuthHeaders } from './apiService';

export type VoiceOptions = {
  relayAvailable?: boolean;
  voice?: string;
  voiceName: string;
  voiceAccent?: string;
  personaName?: string;
  eviVersion?: string;
};

export async function loadProviderOptions(provider: NativeProvider, personaId: string | undefined, signal: AbortSignal): Promise<VoiceOptions> {
  const query = new URLSearchParams({ personaId: personaId || '' });
  const suffix = provider === 'elevenlabs' ? '?' + query : '';
  const response = await fetch(`/api/native-voice/${provider}/options${suffix}`, { headers: await getAuthHeaders(), signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Voice setup is unavailable.');
  return data;
}
