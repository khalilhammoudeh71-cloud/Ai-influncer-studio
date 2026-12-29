import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeVoiceRouter } from './nativeVoice';
import { issueGrokVoiceToken, listGrokVoices, synthesizeGrokClone } from './grokNativeVoice';

test('lists all pages using the same key and returns only name and ID', async () => {
  const urls: URL[] = [];
  const voices = await listGrokVoices('fixture-key', async (url, init) => {
    assert.deepEqual(init?.headers, { Authorization: 'Bearer fixture-key' });
    const page = new URL(String(url));
    urls.push(page);
    return Response.json(page.searchParams.has('pagination_token')
      ? { voices: [{ voice_id: 'alfa', name: 'Alfa' }], pagination_token: null }
      : { voices: [{ voice_id: 'zulu', name: 'Zulu', description: 'private metadata' }], pagination_token: 'next page' });
  });
  assert.equal(urls[1].searchParams.get('pagination_token'), 'next page');
  assert.deepEqual(voices, [{ id: 'alfa', name: 'Alfa' }, { id: 'zulu', name: 'Zulu' }]);
});

test('distinguishes an empty team from provider access errors', async () => {
  assert.deepEqual(await listGrokVoices('key', async () => Response.json({ voices: [] })), []);
  await assert.rejects(listGrokVoices('key', async () => new Response(null, { status: 403 })), /permissions/);
});

test('invalid and missing custom voices cannot mint tokens', async () => {
  let calls = 0;
  const missing: typeof fetch = async () => { calls++; return new Response(null, { status: 404 }); };
  await assert.rejects(issueGrokVoiceToken('key', '', missing), /valid Grok Voice ID/);
  await assert.rejects(issueGrokVoiceToken('key', 'https://example.com/voice', missing), /valid Grok Voice ID/);
  assert.equal(calls, 0);
  await assert.rejects(issueGrokVoiceToken('key', 'rawan123', missing), /not found/);
  assert.equal(calls, 1);
});

test('verifies custom voice ownership and issues an ephemeral connection token', async () => {
  const result = await issueGrokVoiceToken('private-key', 'rawan123', async (url, init) => {
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer private-key');
    if (String(url).endsWith('/custom-voices/rawan123')) return Response.json({ voice_id: 'rawan123', name: 'Rawan' });
    assert.equal(url, 'https://api.x.ai/v1/realtime/client_secrets');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), { expires_after: { seconds: 60 } });
    return Response.json({ client_secret: { value: 'short-lived-token' } });
  });
  assert.deepEqual(result, { voice: 'rawan123', voiceName: 'Rawan', token: 'short-lived-token' });
});

test('list and session routes refuse unrelated Studio accounts before provider or persona access', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected upstream request'); });
  const original = process.env.GROK_VOICE_OWNER_ID;
  process.env.GROK_VOICE_OWNER_ID = 'owner';
  t.after(() => {
    if (original === undefined) delete process.env.GROK_VOICE_OWNER_ID;
    else process.env.GROK_VOICE_OWNER_ID = original;
  });
  const router = createNativeVoiceRouter({
    readPersonas: async () => { throw new Error('Unexpected persona lookup'); },
    assertVoiceAccess: async () => {},
    agentChat: async () => {},
  });
  for (const path of ['/grok/voices', '/grok/session']) {
    const handler = router.stack.find(layer => layer.route?.path === path)!.route!.stack[0].handle;
    let status = 200;
    await handler({ user: { id: 'unrelated' } } as unknown as Parameters<typeof handler>[0], {
      status(code: number) { status = code; return this; },
      json(body: { error: string }) { assert.match(body.error, /configured workspace owner/); },
    } as Parameters<typeof handler>[1], () => { throw new Error('Unexpected next handler'); });
    assert.equal(status, 403);
  }
});

test('Studio requires the exact team clone before sending a complete reply to Grok TTS', async () => {
  const signal = new AbortController().signal;
  const text = 'First sentence. Final sentence.';
  let posts = 0;
  const request: typeof fetch = async (url, init) => {
    if (String(url).includes('/custom-voices/')) return Response.json({voice_id:'owned'});
    assert.equal(String(url),'https://api.x.ai/v1/tts');
    assert.deepEqual(JSON.parse(String(init?.body)),{voice_id:'owned',text,language:'auto'});
    posts++;
    return new Response('mp3',{headers:{'Content-Type':'audio/mpeg'}});
  };
  await assert.rejects(synthesizeGrokClone('key','different',text,signal,request));
  assert.match(await synthesizeGrokClone('key','owned',text,signal,request),/^data:audio\/mpeg;base64,/);
  assert.equal(posts,1);
});
