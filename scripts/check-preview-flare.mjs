// Only verify model metadata on the private spoken-image preview branch.
if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'codex/spoken-image-release') {
  const key = process.env.OPENAI_API_KEY;
  const model = 'gpt-image-2.6-flare';
  if (!key) {
    console.log('[preview model check] OPENAI_API_KEY is missing.');
  } else {
    try {
      const response = await fetch(`https://api.openai.com/v1/models/${model}`, {
        headers: { Authorization: `Bearer ${key}` },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      const result = response.ok ? await response.json() : null;
      console.log(`[preview model check] ${model} HTTP ${response.status}; exact model confirmed: ${result?.id === model}.`);
    } catch {
      console.log('[preview model check] Model metadata request did not complete.');
    }
  }
}

// This one preview build verifies the deployed Scribe setting with generated test audio.
if (process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'codex/spoken-image-release' &&
    process.env.VERCEL_GIT_COMMIT_MESSAGE === 'Verify Preview Scribe with synthetic speech') {
  const { readFile } = await import('node:fs/promises');
  const key = process.env.ELEVENLABS_API_KEY || process.env.Elevenlabs_api_key;
  if (!key) {
    console.log('[preview Scribe check] Preview credential is missing.');
  } else {
    try {
      const clip = await readFile(new URL('./fixtures/synthetic-lighthouse-command.m4a', import.meta.url));
      const form = new FormData();
      form.set('file', new Blob([clip], { type: 'audio/mp4' }), 'synthetic-command.m4a');
      form.set('model_id', 'scribe_v2');
      form.set('tag_audio_events', 'false');
      const response = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST', headers: { 'xi-api-key': key }, body: form, redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      const data = response.ok ? await response.json() : null;
      console.log(`[preview Scribe check] HTTP ${response.status}; expected phrase confirmed: ${/lighthouse at sunrise/i.test(data?.text || '')}.`);
    } catch {
      console.log('[preview Scribe check] Synthetic transcription request did not complete.');
    }
  }
}

// Check session setup on explicit preview verification builds. No audio is sent.
const verifyNewRealtimeKey = process.env.VERCEL_GIT_COMMIT_MESSAGE === 'Verify the dedicated Preview Realtime key';
if (process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'codex/spoken-image-release' &&
    (verifyNewRealtimeKey || process.env.VERCEL_GIT_COMMIT_MESSAGE === 'Add Super Agent native speech model options')) {
  const openai = async () => {
    const key = verifyNewRealtimeKey ? process.env.OPENAI_REALTIME_API_KEY :
      process.env.OPENAI_REALTIME_API_KEY || process.env.Openai_api_key || process.env.OPENAI_API_KEY;
    if (!key) { console.log('[preview voice check] OpenAI key missing.'); return; }
    for (const model of ['gpt-realtime-2.1', 'gpt-realtime-2.1-mini', 'gpt-realtime-1.5']) {
      try {
        const response = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: 60 },
            session: { type: 'realtime', model, output_modalities: ['audio'], audio: { output: { voice: 'marin' } } } }),
        });
        console.log(`[preview voice check] OpenAI ${model} session HTTP ${response.status}.`);
        await response.body?.cancel();
        if (response.status === 401 || response.status === 403) break;
      } catch { console.log(`[preview voice check] OpenAI ${model} session request did not complete.`); }
    }
  };
  const gemini = async () => {
    const key = process.env.GEMINI_API_KEY || process.env.Gemini_api_key || process.env.gemini_api_key;
    if (!key) { console.log('[preview voice check] Gemini key missing.'); return; }
    try {
      const model = 'models/gemini-4-live';
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uses: 1, bidiGenerateContentSetup: { model, generationConfig: { responseModalities: ['AUDIO'] } } }),
      });
      console.log(`[preview voice check] Gemini token HTTP ${response.status}.`);
      if (!response.ok) return;
      const { name } = await response.json();
      if (typeof name !== 'string' || !name.startsWith('auth_tokens/')) return;
      const url = new URL('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained');
      url.searchParams.set('access_token', name);
      const WebSocketClient = (await import('ws')).default;
      await new Promise(resolve => {
        const socket = new WebSocketClient(url, { handshakeTimeout: 8000 });
        const timer = setTimeout(() => socket.terminate(), 9000);
        socket.on('error', () => {});
        socket.on('open', () => socket.send(JSON.stringify({ setup: { model } })));
        socket.on('message', data => {
          try {
            if (JSON.parse(data.toString()).setupComplete) {
              console.log('[preview voice check] Gemini 4 Live setup acknowledged.');
              socket.close();
            }
          } catch { socket.close(); }
        });
        socket.on('close', code => { clearTimeout(timer); console.log(`[preview voice check] Gemini socket closed (${code}).`); resolve(); });
      });
    } catch { console.log('[preview voice check] Gemini session request did not complete.'); }
  };
  await Promise.all([openai(), ...(verifyNewRealtimeKey ? [] : [gemini()])]);
}
