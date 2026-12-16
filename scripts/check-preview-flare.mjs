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
