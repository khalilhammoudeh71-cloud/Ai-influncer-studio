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
