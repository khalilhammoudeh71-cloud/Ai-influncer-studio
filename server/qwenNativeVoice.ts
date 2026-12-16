import { createHmac, timingSafeEqual } from 'node:crypto';
import { QWEN_SAMPLE_RATE, QWEN_VOICE_MODEL, QWEN_VOICE_REGION, QWEN_WAV_MAX_BYTES, type QwenVoiceBinding } from '../shared/qwenVoice';

export class QwenVoiceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function qwenVoiceConfig(userId: string) {
  if (!process.env.QWEN_VOICE_OWNER_ID || process.env.QWEN_VOICE_OWNER_ID !== userId) {
    throw new QwenVoiceError(403, 'Qwen Realtime is available to the configured Studio owner.');
  }
  const key = process.env.QWEN_VOICE_DASHSCOPE_API_KEY;
  const workspace = process.env.QWEN_VOICE_WORKSPACE_ID;
  if (!key || !workspace || !/^[a-z0-9-]{1,63}$/i.test(workspace)) {
    throw new QwenVoiceError(503, 'Configure a Singapore Model Studio workspace and its server-side Qwen voice key.');
  }
  return { key, workspace, origin: `https://${workspace}.ap-southeast-1.maas.aliyuncs.com` };
}

type Config = ReturnType<typeof qwenVoiceConfig>;

function voiceProof(config: Config, owner: string, persona: string, voice: string) {
  return createHmac('sha256', config.key)
    .update(JSON.stringify(['studio-qwen-voice-v1', config.workspace, owner, persona, QWEN_VOICE_MODEL, QWEN_VOICE_REGION, voice]))
    .digest('hex');
}

function isVoiceId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
}

export function verifyQwenVoice(config: Config, owner: string, persona: string, value: unknown) {
  const binding = value as Partial<QwenVoiceBinding> | undefined;
  if (!binding || !isVoiceId(binding.voice) || binding.model !== QWEN_VOICE_MODEL || binding.region !== QWEN_VOICE_REGION ||
    typeof binding.proof !== 'string' || !/^[a-f0-9]{64}$/.test(binding.proof) ||
    !timingSafeEqual(Buffer.from(binding.proof, 'hex'), Buffer.from(voiceProof(config, owner, persona, binding.voice), 'hex'))) {
    throw new QwenVoiceError(400, 'Enroll a Qwen voice for this persona and workspace before starting a call.');
  }
  return binding.voice;
}

export function qwenEnrollmentAudio(value: unknown, maxSeconds = 60) {
  const prefix = 'data:audio/wav;base64,';
  const invalid = () => new QwenVoiceError(400, `Use a 3–${maxSeconds} second mono 24 kHz, 16-bit PCM WAV recording.`);
  if (typeof value !== 'string' || !value.startsWith(prefix) || value.length > prefix.length + Math.ceil(QWEN_WAV_MAX_BYTES / 3) * 4) throw invalid();
  const encoded = value.slice(prefix.length);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || bytes.length < 44 || bytes.length > QWEN_WAV_MAX_BYTES ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
    bytes.readUInt32LE(4) !== bytes.length - 8) throw invalid();

  let validFormat = false;
  let sampleBytes = 0;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const chunk = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size + size % 2 > bytes.length) throw invalid();
    if (chunk === 'fmt ') {
      validFormat = size >= 16 && bytes.readUInt16LE(start) === 1 && bytes.readUInt16LE(start + 2) === 1 &&
        bytes.readUInt32LE(start + 4) === QWEN_SAMPLE_RATE && bytes.readUInt32LE(start + 8) === QWEN_SAMPLE_RATE * 2 &&
        bytes.readUInt16LE(start + 12) === 2 && bytes.readUInt16LE(start + 14) === 16;
    }
    if (chunk === 'data') sampleBytes += size;
    offset = start + size + size % 2;
  }
  if (!validFormat || sampleBytes % 2 || sampleBytes < QWEN_SAMPLE_RATE * 2 * 3 || sampleBytes > QWEN_SAMPLE_RATE * 2 * maxSeconds) throw invalid();
  return value;
}

export async function enrollQwenVoice(config: Config, owner: string, persona: string, input: { name?: unknown; audio?: unknown; speakerConsent?: unknown }, request = fetch): Promise<QwenVoiceBinding> {
  if (input.speakerConsent !== true) throw new QwenVoiceError(400, 'Confirm the speaker gave permission to clone and use this recording.');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!/^[A-Za-z0-9_]{1,16}$/.test(name)) throw new QwenVoiceError(400, 'Use 1–16 letters, numbers, or underscores for the voice name.');
  const audio = qwenEnrollmentAudio(input.audio);
  const response = await request(`${config.origin}/api/v1/services/audio/tts/customization`, {
    method: 'POST', headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'qwen-voice-enrollment', parameters: { voice_clone_mode: 'normal' },
      input: { action: 'create', target_model: QWEN_VOICE_MODEL, preferred_name: name, audio: { data: audio } } }),
    redirect: 'error', signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    const code = typeof failure?.code === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,59}$/.test(failure.code)
      ? failure.code : undefined;
    const reference = code ? `${response.status}, ${code}` : String(response.status);
    let guidance = 'Check Model Studio before trying again.';
    if (response.status === 401 || response.status === 403) {
      guidance = 'Check that the Singapore workspace key has access to Qwen voice enrollment.';
    } else if (response.status === 402 || code === 'Arrearage' || code === 'AllocationQuota.FreeTierOnly') {
      guidance = 'Check Model Studio billing and model quota.';
    } else if (code?.startsWith('Audio.')) {
      guidance = 'Try a short recording with clear, continuous speech and no background music.';
    }
    throw new QwenVoiceError(502, `Alibaba Cloud rejected voice enrollment (${reference}). ${guidance}`);
  }
  const voice = (await response.json()).output?.voice;
  if (!isVoiceId(voice)) throw new QwenVoiceError(502, 'Qwen did not return a usable voice ID. Check Model Studio before trying again.');
  return { voice, name, model: QWEN_VOICE_MODEL, region: QWEN_VOICE_REGION, proof: voiceProof(config, owner, persona, voice) };
}

export async function qwenAnswerSdp(config: Config, value: unknown, request = fetch) {
  if (typeof value !== 'string' || value.length > 32768 || !/^v=0\r?\n/.test(value) ||
    !/^m=audio\s/m.test(value) || !/^m=application\s/m.test(value) || /^m=video\s/m.test(value)) {
    throw new QwenVoiceError(400, 'Invalid audio-only WebRTC offer.');
  }
  const response = await request(`${config.origin}/api/v1/webrtc/realtime?model=${QWEN_VOICE_MODEL}`, {
    method: 'POST', headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/sdp' },
    body: value, redirect: 'error', signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new QwenVoiceError(502, 'Qwen rejected the WebRTC connection. Check model access and the Singapore workspace.');
  const sdp = await response.text();
  if (sdp.length > 32768 || !/^v=0\r?\n/.test(sdp)) throw new QwenVoiceError(502, 'Qwen returned an invalid WebRTC answer.');
  return sdp.trim().replace(/\r?\n/g, '\r\n') + '\r\n';
}
