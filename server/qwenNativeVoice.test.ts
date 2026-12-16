import test from 'node:test';
import assert from 'node:assert/strict';
import { QWEN_VOICE_MODEL } from '../shared/qwenVoice';
import { enrollQwenVoice, qwenAnswerSdp, qwenVoiceConfig, verifyQwenVoice } from './qwenNativeVoice';
import { createNativeVoiceRouter } from './nativeVoice';

const config = { key: 'server-only-key', workspace: 'test-space', origin: 'https://test-space.ap-southeast-1.maas.aliyuncs.com' };
const offer = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const wav = Buffer.alloc(44 + 3 * 24000 * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const audio = 'data:audio/wav;base64,' + wav.toString('base64');
const payload = { name: 'Rawan_Qwen', audio, speakerConsent: true };

test('enrollment requires explicit consent, a valid WAV, and a supported name before any upstream request', async () => {
  const rejectNetwork: typeof fetch = async () => { throw new Error('Unexpected network'); };
  await assert.rejects(enrollQwenVoice(config, 'owner', 'persona', { ...payload, speakerConsent: false }, rejectNetwork), /permission/);
  await assert.rejects(enrollQwenVoice(config, 'owner', 'persona', { ...payload, audio: 'data:audio/wav;base64,AAAA' }, rejectNetwork), /PCM WAV/);
  await assert.rejects(enrollQwenVoice(config, 'owner', 'persona', { ...payload, name: 'bad name' }, rejectNetwork), /underscores/);
});

test('enrollment and WebRTC use the same Singapore workspace, key and exact model', async () => {
  const issued = await enrollQwenVoice(config, 'owner', 'persona', payload, async (url, init) => {
    assert.equal(url, config.origin + '/api/v1/services/audio/tts/customization');
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer server-only-key');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.input.target_model, QWEN_VOICE_MODEL);
    assert.equal(body.input.audio.data, audio);
    return Response.json({ output: { voice: 'qwen-omni-vc-clone1' } });
  });
  assert.equal(verifyQwenVoice(config, 'owner', 'persona', issued), 'qwen-omni-vc-clone1');
  assert.throws(() => verifyQwenVoice(config, 'other', 'persona', issued), /Enroll/);
  assert.throws(() => verifyQwenVoice(config, 'owner', 'other', issued), /Enroll/);
  assert.throws(() => verifyQwenVoice({ ...config, workspace: 'other' }, 'owner', 'persona', issued), /Enroll/);
  assert.throws(() => verifyQwenVoice(config, 'owner', 'persona', { ...issued, voice: 'fake' }), /Enroll/);
  assert.throws(() => verifyQwenVoice(config, 'owner', 'persona', { ...issued, model: 'qwen3.5' }), /Enroll/);
  assert.equal(JSON.stringify(issued).includes(config.key), false);
  const answer = await qwenAnswerSdp(config, offer, async (url, init) => {
    assert.equal(url, config.origin + '/api/v1/webrtc/realtime?model=' + QWEN_VOICE_MODEL);
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer server-only-key');
    assert.equal(init?.body, offer);
    return new Response(offer);
  });
  assert.equal(answer, offer);
  await assert.rejects(qwenAnswerSdp(config, offer + 'm=video 9\r\n', async () => { throw new Error('Unexpected network'); }), /audio-only/);
});

test('only the configured owner reaches the enrollment and SDP services', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network'); });
  const before = process.env.QWEN_VOICE_OWNER_ID;
  process.env.QWEN_VOICE_OWNER_ID = 'owner';
  t.after(() => {
    if (before === undefined) delete process.env.QWEN_VOICE_OWNER_ID;
    else process.env.QWEN_VOICE_OWNER_ID = before;
  });
  assert.throws(() => qwenVoiceConfig('other'), /configured Studio owner/);
  const router = createNativeVoiceRouter({
    readPersonas: async () => { throw new Error('Unexpected lookup'); },
    assertVoiceAccess: async () => {},
    agentChat: async () => {},
  });
  for (const path of ['/qwen/enroll', '/qwen/session']) {
    const handler = router.stack.find(layer => layer.route?.path === path)!.route!.stack[0].handle;
    let status = 200;
    await handler({ user: { id: 'other' }, body: payload } as unknown as Parameters<typeof handler>[0], {
      status(code: number) { status = code; return this; },
      json(body: { error: string }) { assert.match(body.error, /configured Studio owner/); },
    } as Parameters<typeof handler>[1], () => { throw new Error('Unexpected next handler'); });
    assert.equal(status, 403);
  }
});
