import test from 'node:test';
import assert from 'node:assert/strict';
import { spokenImageCommand } from '../shared/spokenImageCommand';
import { claimSpokenImageMediaJob, definitiveSpokenPrimaryUnavailable, shouldTrySpokenImageFallback, SPOKEN_IMAGE_FALLBACK, SPOKEN_IMAGE_PRIMARY, spokenImageJobId, spokenImageQuoteWithinLimit, verifySpokenImageJob } from './spokenImageJob';

const primary = { id: SPOKEN_IMAGE_PRIMARY, name: 'GPT Image 2.6 Flare', hasReferenceImage: true };
const fallback = { id: SPOKEN_IMAGE_FALLBACK, name: 'Seedream 5.5 Image Generator & Editor', hasReferenceImage: true };
const phrase = 'Generate an image of a sunset by the sea';
function request(finalizedTurn = phrase) {
  const command = spokenImageCommand(finalizedTurn);
  assert.equal(command.kind, 'image');
  return { finalizedTurn, prompt: command.prompt, requestedModel: command.requestedModel };
}

function dependencies(text = phrase, models = [primary, fallback]) {
  return { transcribe: async () => ({ text, logprobs: [{ logprob: -.1 }] }), catalog: async () => models, authorizeSpend: async () => {} };
}

test('speculation, questions, incomplete phrases, and multi-action plans cannot authorize an image', () => {
  for (const line of ['What if we generate an image of a sea?', 'I said “generate a photo of a sea”', 'Don’t generate a photo of a sea',
    'Generate a photo of the sea, or maybe a forest', 'Generate an image', 'Generate an image of the sky and then post it',
    'Generate an image using', 'Generate an image right now', 'Yes']) {
    assert.notEqual(spokenImageCommand(line).kind, 'image', line);
  }
  assert.deepEqual(spokenImageCommand('اعملي صورة عن البحر باستخدام Seedream 5.5'), { kind: 'image', prompt: 'البحر', requestedModel: 'Seedream 5.5' });
});

test('requires audio-confirmed agreement with the finalized turn, scene and explicit model', async () => {
  const command = phrase + ' using Seedream 5.5';
  assert.equal((await verifySpokenImageJob(request(command), dependencies(command))).model.id, fallback.id);
  await assert.rejects(verifySpokenImageJob(request(command), dependencies(phrase + ' using GPT 2.6')), /couldn’t verify/);
  await assert.rejects(verifySpokenImageJob({ ...request(command), prompt: 'A different scene' }, dependencies(command)), /complete image command/);
  await assert.rejects(verifySpokenImageJob(request(command), { ...dependencies(command), transcribe: async () => ({ text: command, logprobs: [] }) }), /couldn’t verify/);
});

test('defaults prefer exact GPT 2.6 Flare and only the verified Seedream 5.5 fallback', async () => {
  const normal = await verifySpokenImageJob(request(), dependencies());
  assert.equal(normal.model.id, primary.id);
  assert.equal(normal.fallback?.id, fallback.id);
  assert.equal(normal.usedFallback, false);
  const missing = await verifySpokenImageJob(request(), dependencies(phrase, [fallback]));
  assert.equal(missing.model.id, fallback.id);
  assert.equal(missing.usedFallback, true);
  const explicit = phrase + ' using GPT 2.6';
  const flare = phrase + ' using GPT Image 2.6 Flare';
  assert.equal((await verifySpokenImageJob(request(flare), dependencies(flare))).model.id, 'openai:gpt-image-2.6-flare');
  const sunburst = phrase + ' using GPT Image 2.6 Sunburst';
  await assert.rejects(verifySpokenImageJob(request(sunburst), dependencies(sunburst)), /unavailable/);
  const resolved = await verifySpokenImageJob(request(explicit), dependencies(explicit));
  assert.equal(resolved.model.id, primary.id);
  assert.equal(resolved.fallback, undefined);
  await assert.rejects(verifySpokenImageJob(request(explicit), dependencies(explicit, [fallback])), /unavailable/);
  const ambiguous = phrase + ' using Shared Model';
  await assert.rejects(verifySpokenImageJob(request(ambiguous), dependencies(ambiguous, [
    { ...primary, name: 'Shared Model' }, { ...fallback, name: 'Shared Model' },
  ])), /ambiguous/);
});

test('quota and spending ceiling stop execution without switching models', async () => {
  const checked: string[] = [];
  await assert.rejects(verifySpokenImageJob(request(), {
    ...dependencies(), authorizeSpend: async model => { checked.push(model.id); throw new Error('Insufficient credits'); },
  }), /Insufficient credits/);
  assert.deepEqual(checked, [primary.id]);
  assert.throws(() => spokenImageQuoteWithinLimit(1, undefined), /configured/);
  assert.doesNotThrow(() => spokenImageQuoteWithinLimit(2, 2));
  assert.throws(() => spokenImageQuoteWithinLimit(3, 2), /exceeds/);
  assert.throws(() => spokenImageQuoteWithinLimit(3, 20), /exceeds/);
});

test('fallback requires a definitive primary model failure, never timeout, policy, or unknown outcomes', () => {
  for (const status of [200, 202, 400, 401, 403, 429, 500, 502, 503, 504]) {
    assert.equal(shouldTrySpokenImageFallback(primary.id, fallback.id, { status, payload: { definitiveModelUnavailable: true } }), false);
  }
  assert.equal(shouldTrySpokenImageFallback(primary.id, null, { status: 404, payload: { definitiveModelUnavailable: true } }), false);
  assert.equal(shouldTrySpokenImageFallback(primary.id, fallback.id, { status: 404 }), false);
  assert.equal(shouldTrySpokenImageFallback(primary.id, fallback.id, { status: 404, payload: { definitiveModelUnavailable: true } }), true);
  assert.equal(definitiveSpokenPrimaryUnavailable({ status: 403, code: 'model_not_found' }), false);
  assert.equal(definitiveSpokenPrimaryUnavailable({ status: 404, code: 'model_not_found', message: 'does not exist or you do not have access' }), false);
  assert.equal(definitiveSpokenPrimaryUnavailable({ status: 404, code: 'model_not_found', message: 'The model does not exist' }), true);
});

test('same recorded turn uses the same receipt across reconnects and conversation surfaces', () => {
  const audio = new Uint8Array([42, 51, 61]);
  assert.equal(spokenImageJobId('owner', audio), spokenImageJobId('owner', Uint8Array.from(audio)));
  assert.notEqual(spokenImageJobId('other', audio), spokenImageJobId('owner', audio));
  assert.notEqual(spokenImageJobId('owner', new Uint8Array([42, 51, 62])), spokenImageJobId('owner', audio));
});

test('concurrent verified requests claim one job, and an erased job cannot replay its turn', { skip: !process.env.PGLITE_MODULE }, async () => {
  const { PGlite } = await import(process.env.PGLITE_MODULE!);
  const { drizzle } = await import('drizzle-orm/pglite');
  const pg = new PGlite();
  try {
    await pg.exec(`CREATE TABLE workspace_states (user_id text, state_key text, value text, updated_at timestamptz default now(), primary key (user_id,state_key));
      CREATE TABLE media_jobs (
        id text primary key, agent_run_id text, user_id text, persona_client_id text, kind text,
        status text, request text, result text, error text, model_id text, fallback_model_id text,
        attempt integer default 0, used_fallback boolean, progress integer default 0, stage text,
        cancel_requested boolean default false, created_at timestamptz default now(), started_at timestamptz,
        updated_at timestamptz default now(), completed_at timestamptz
      );`);
    const database = drizzle(pg);
    const verified = await verifySpokenImageJob(request(), dependencies());
    const jobId = spokenImageJobId('owner', Uint8Array.from([11, 22, 33]));
    const persona = { jobId, owner: 'owner', personaId: 'rawan', verified };
    const agent = { jobId, owner: 'owner', conversationId: 'project', verified };
    const results = await Promise.all([claimSpokenImageMediaJob(database, persona), claimSpokenImageMediaJob(database, agent)]);
    assert.equal(results.filter(Boolean).length, 1);
    const one = (await pg.query('SELECT id FROM media_jobs')).rows;
    assert.deepEqual(one, [{ id: jobId }]);
    await pg.exec('DELETE FROM media_jobs');
    assert.equal(await claimSpokenImageMediaJob(database, agent), undefined);
    const next = { ...agent, jobId: spokenImageJobId('owner', Uint8Array.from([11, 22, 34])) };
    await pg.exec("ALTER TABLE media_jobs ADD CONSTRAINT fixture_failure CHECK (kind <> 'image')");
    await assert.rejects(claimSpokenImageMediaJob(database, next));
    await pg.exec('ALTER TABLE media_jobs DROP CONSTRAINT fixture_failure');
    const agentJob = await claimSpokenImageMediaJob(database, next);
    assert.equal(JSON.parse(agentJob.request).spokenConversationId, 'project');
    assert.equal(JSON.parse(agentJob.request).requestMode, 'studio');
  } finally { await pg.close(); }
});

test('spoken output counts are clarified instead of billed as a single image', async () => {
  for (const phrase of ['Generate three images of the sea using Seedream 5.5',
    'Generate 3 photos of the sea', 'Generate an image of the sea, three variants, and make three versions',
    'Generate an image of the sea in three variations', 'Generate an image of the sea using Seedream 5.5, make it three',
    'Generate an image of the sea, three total',
    'اعملي ثلاث صور عن البحر']) {
    assert.deepEqual(spokenImageCommand(phrase), { kind: 'clarify', reason: 'count' });
    await assert.rejects(verifySpokenImageJob({ finalizedTurn: phrase, prompt: 'the sea', requestedModel: null }, {
      ...dependencies(), transcribe: async () => { throw new Error('Count rejection should occur before transcription'); },
    }), /one image/);
  }
  assert.equal(spokenImageCommand('Generate one image of three birds by the sea').kind, 'image');
  assert.equal(spokenImageCommand('Generate 1 image of the sea').kind, 'image');
});
