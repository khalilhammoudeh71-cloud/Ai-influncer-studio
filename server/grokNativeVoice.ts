import { grokVoiceId } from '../shared/grokVoice';

export class GrokVoiceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function grokVoiceKey(userId: string) {
  // Grok connection tokens act on the configured team and cannot be bound to one voice.
  if (!process.env.GROK_VOICE_OWNER_ID || process.env.GROK_VOICE_OWNER_ID !== userId) {
    throw new GrokVoiceError(403, 'Grok voice access is available to the configured workspace owner.');
  }
  const key = process.env.GROK_VOICE_API_KEY || process.env.XAI_API_KEY;
  if (!key) throw new GrokVoiceError(503, 'Grok voice access needs a server-side API key for the team that owns the voice.');
  return key;
}

export async function verifyGrokClone(key: string, value: unknown, request = fetch) {
  const voice = grokVoiceId(value);
  if (!voice) throw new GrokVoiceError(400, 'Save a valid Grok Voice ID first.');
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const checked = await request(`https://api.x.ai/v1/custom-voices/${encodeURIComponent(voice)}`, { headers, signal: AbortSignal.timeout(10000) });
  if (checked.status === 404) throw new GrokVoiceError(404, 'This custom voice was not found in the configured Grok team.');
  if (!checked.ok) throw new GrokVoiceError(503, 'Could not verify the custom voice. Check the Grok team and API key permissions.');
  const customVoice = await checked.json();
  if (customVoice.voice_id !== voice) throw new GrokVoiceError(503, 'Grok did not confirm the selected voice.');
  return { voice, headers, customVoice };
}

export async function synthesizeGrokClone(key: string, value: unknown, text: string, signal: AbortSignal, request = fetch) {
  const { voice, headers } = await verifyGrokClone(key, value, request);
  signal.throwIfAborted();
  const response = await request('https://api.x.ai/v1/tts', {
    method: 'POST', headers, signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    body: JSON.stringify({ voice_id: voice, language: 'auto', text }),
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) {
    throw new GrokVoiceError(response.status === 429 ? 429 : 502, 'Grok could not speak this reply. No replacement voice was used.');
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new GrokVoiceError(502, 'Grok returned empty audio.');
  return 'data:audio/mpeg;base64,' + audio.toString('base64');
}

export async function issueGrokVoiceToken(key: string, value: unknown, request = fetch) {
  const { voice, headers, customVoice } = await verifyGrokClone(key, value, request);
  const response = await request('https://api.x.ai/v1/realtime/client_secrets', {
    method: 'POST', headers, body: JSON.stringify({ expires_after: { seconds: 60 } }), signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new GrokVoiceError(503, 'Grok could not issue a connection token. Check the server key and voice access.');
  const data = await response.json();
  const token = data.value ?? data.client_secret?.value;
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~-]+$/.test(token)) throw new GrokVoiceError(503, 'Grok returned an invalid connection token.');
  return { token, voice, voiceName: typeof customVoice.name === 'string' ? customVoice.name : 'Grok custom voice' };
}

export async function listGrokVoices(key: string, request = fetch) {
  const voices = new Map<string, { id: string; name: string }>();
  const seenTokens = new Set<string>();
  const signal = AbortSignal.timeout(10000);
  const url = new URL('https://api.x.ai/v1/custom-voices');
  url.searchParams.set('limit', '100');
  for (;;) {
    const response = await request(url.toString(), { headers: { Authorization: `Bearer ${key}` }, signal });
    if (!response.ok) throw new GrokVoiceError(503, 'Could not read saved voices. Check the Grok team and API key permissions.');
    const data = await response.json();
    if (!Array.isArray(data.voices)) throw new GrokVoiceError(503, 'Grok returned an invalid voice list.');
    for (const voice of data.voices) {
      const id = grokVoiceId(voice?.voice_id);
      if (id) voices.set(id, { id, name: typeof voice.name === 'string' && voice.name.trim() ? voice.name : id });
    }
    const next = data.pagination_token;
    if (!next) break;
    if (typeof next !== 'string' || seenTokens.has(next)) throw new GrokVoiceError(503, 'Grok returned an invalid voice list cursor.');
    seenTokens.add(next);
    url.searchParams.set('pagination_token', next);
  }
  return [...voices.values()].sort((a, b) => a.name.localeCompare(b.name));
}
