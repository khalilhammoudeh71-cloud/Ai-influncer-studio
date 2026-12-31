import test from 'node:test';
import assert from 'node:assert/strict';
import { TokenVerifier } from 'livekit-server-sdk';
import { avatarConfig, validAvatarFrame, startAvatar } from './liveCallAvatar';

const env = {
  LEMONSLICE_API_KEY: 'api-key-test',
  LIVEKIT_URL: 'wss://room.invalid',
  LIVEKIT_API_KEY: 'test-key',
  LIVEKIT_API_SECRET: 'an-example-only-secret-of-at-least-32-bytes',
  CALL_AVATAR_USER_IDS: 'test-1,test-2',
  LEMONSLICE_MODEL: 'cwm-1',
};
const frame = { image: '/9j/' + Buffer.alloc(100).toString('base64'), aspect: '2x3' };

test('chargeable video sessions need server credentials and an enabled account', () => {
  assert.ok(avatarConfig('test-1', env));
  assert.equal(avatarConfig('test-3', env), undefined);
  assert.equal(avatarConfig('test-1', { ...env, LIVEKIT_API_SECRET: '' }), undefined);
  assert.equal(avatarConfig('test-1', { ...env, LIVEKIT_URL: 'ws://untrusted' }), undefined);
  assert.ok(validAvatarFrame(frame));
  assert.ok(!validAvatarFrame({ ...frame, image: 'https://example.org/a.jpg' }));
  assert.ok(!validAvatarFrame({ ...frame, aspect: 'zoom' }));
});
test('live video disables reframing and issues separate room grants without returning publish credentials', async () => {
  const config = avatarConfig('test-2', env)!;
  const verifier = new TokenVerifier(config.apiKey, config.secret);
  let request: any;
  const run = () =>
    startAvatar(config, frame, async (url, opts) => {
      assert.equal(url, 'https://lemonslice.com/api/liveai/sessions');
      request = JSON.parse(String(opts?.body));
      return Response.json({ websocket_address: 'wss://test.invalid', session_id: 'session-id' });
    });
  const result = await run();
  assert.equal(request.livekit_properties.simulcast, true);
  assert.equal(request.edit_image, false);
  for (const prompt of [request.agent_prompt, request.agent_idle_prompt]) {
    assert.match(prompt, /original outfit, camera distance and framing/);
  }
  assert.equal(request.action_engine, 'natural');
  assert.equal(request.agent_image_base64, frame.image);
  assert.equal(request.audio_sample_rate, 16000);
  assert.equal(request.aspect_ratio, '2x3');
  const a = await verifier.verify(request.livekit_properties.livekit_token);
  const b = await verifier.verify(result.token);
  // The first participant creates the room. Both join orders must use the same clock.
  assert.equal(a.roomConfig?.syncStreams, true);
  assert.equal(b.roomConfig?.syncStreams, true);
  assert.equal(a.sub, 'performer');
  assert.equal(a.video?.canPublish, true);
  assert.equal(a.video?.canSubscribe, false);
  assert.equal(a.video?.room, b.video?.room);
  assert.equal(b.video?.canPublish, false);
  assert.equal(b.video?.canPublishData, false);
  assert.equal(b.video?.canSubscribe, true);
  assert.deepEqual(Object.keys(result).sort(), ['socket', 'token', 'url']);
  assert.notEqual((await verifier.verify((await run()).token)).video?.room, b.video?.room);
});
test('failed provider sessions expose no API keys or raw errors', async () => {
  await assert.rejects(
    startAvatar(
      avatarConfig('test-1', env)!,
      frame,
      async () => new Response(env.LEMONSLICE_API_KEY, { status: 403 }),
    ),
    /^Error: Session unavailable$/,
  );
});
