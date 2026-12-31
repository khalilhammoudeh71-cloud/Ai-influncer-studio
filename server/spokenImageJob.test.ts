import test from 'node:test';
import assert from 'node:assert/strict';
import { spokenImageCommand } from '../shared/spokenImageCommand';
import { callPortrait } from '../shared/callPortrait';
import { directImageEstimate } from './openai-image-models';
import { quoteCredits } from './studioBilling';
import { approvedSpokenPrices, reviewSpokenImage, spokenImageLimit, checkSpokenImageApproval, claimSpokenImageMediaJob, definitiveSpokenPrimaryUnavailable, shouldTrySpokenImageFallback, SPOKEN_IMAGE_FALLBACK, SPOKEN_IMAGE_PRIMARY, spokenImageJobId, spokenImageQuoteWithinLimit, verifySpokenImageJob } from './spokenImageJob';

const primary = { id: SPOKEN_IMAGE_PRIMARY, name: 'GPT Image 2.6 Flare', hasReferenceImage: true };
const fallback = { id: SPOKEN_IMAGE_FALLBACK, name: 'Seedream 5.5 Image Generator & Editor', hasReferenceImage: true };
const phrase = 'Generate an image of a sunset by the sea';

test('the hosted selfie fits the converted wallet ceiling only after reviewing its actual price', async () => {
  const finalizedTurn = 'Um, I want you to send me a selfie of you.';
  const command = callPortrait(finalizedTurn);
  assert.ok(command);
  const credits = quoteCredits('image', directImageEstimate(primary.id), 1, primary.id);
  assert.equal(credits, 7);
  const limit = spokenImageLimit('8', true);
  assert.equal(limit, 8);
  const prices = await reviewSpokenImage(command.requestedModel, true, [primary, fallback],
    async id => id === primary.id ? credits : 9, limit);
  assert.deepEqual(prices, [{ id: primary.id, name: primary.name, credits }]);
  const verified = await verifySpokenImageJob({ ...command, finalizedTurn, portraitShortcut: true }, {
    ...dependencies(), authorizeSpend: async model => checkSpokenImageApproval(model.id, credits, limit, prices),
  });
  assert.equal(verified.model.id, primary.id);
  assert.throws(() => checkSpokenImageApproval(primary.id, 7, limit, undefined), /refresh/i);
  assert.throws(() => checkSpokenImageApproval(primary.id, 8, limit, prices), /price/i);
  assert.throws(() => checkSpokenImageApproval(fallback.id, 7, limit, prices), /price/i);
  assert.throws(() => checkSpokenImageApproval(primary.id, 9, limit, [{id: primary.id, credits: 900}]), /exceeds/);
  assert.throws(() => checkSpokenImageApproval(primary.id, 7, limit, [{id: primary.id, credits: '7'}]), /price/i);
  assert.throws(() => checkSpokenImageApproval(primary.id, 7, limit, [...prices, ...prices]), /price/i);
});

test('spoken image limits stay fail-closed and respect lower configured limits on both wallets', async () => {
  for (const bad of [undefined, '', '1.5', -1, '0', 'NaN']) assert.equal(spokenImageLimit(bad, true), null);
  assert.equal(spokenImageLimit(100, true), 8);
  assert.equal(spokenImageLimit(100, false), 2);
  assert.equal(spokenImageLimit(1, true), 1);
  assert.doesNotThrow(() => checkSpokenImageApproval(primary.id, 2, 2, undefined));
  await assert.rejects(reviewSpokenImage(null, true, [primary], async () => 7, null), /configured/);
  await assert.rejects(reviewSpokenImage('Seedream 5.5', true, [primary, fallback], async () => 7, 6), /exceeds/);
  const prices = await reviewSpokenImage(null, true, [primary, fallback], async id => id === primary.id ? 7 : 8, 8);
  assert.equal(prices.length, 2);
  assert.doesNotThrow(() => checkSpokenImageApproval(fallback.id, 8, 8, prices));
});
function request(finalizedTurn = phrase) {
  const command = spokenImageCommand(finalizedTurn);
  assert.equal(command.kind, 'image');
  return { finalizedTurn, prompt: command.prompt, requestedModel: command.requestedModel };
}

function dependencies(models = [primary, fallback]) {
  return { catalog: async () => models, authorizeSpend: async () => {} };
}

test('speculation, questions, incomplete phrases, and multi-action plans cannot authorize an image', () => {
  for (const line of ['What if we generate an image of a sea?', 'I said “generate a photo of a sea”', 'Don’t generate a photo of a sea',
    'Generate a photo of the sea, or maybe a forest', 'Generate an image', 'Generate an image of the sky and then post it',
    'Generate an image using', 'Generate an image right now', 'Yes']) {
    assert.notEqual(spokenImageCommand(line).kind, 'image', line);
  }
  assert.deepEqual(spokenImageCommand('اعملي صورة عن البحر باستخدام Seedream 5.5'), { kind: 'image', prompt: 'البحر', requestedModel: 'Seedream 5.5' });
});

test('the approved scene and exact model must match the spoken request', async () => {
  const command = phrase + ' using Seedream 5.5';
  assert.equal((await verifySpokenImageJob(request(command), dependencies())).model.id, fallback.id);
  await assert.rejects(verifySpokenImageJob({ ...request(command), prompt: 'A different scene' }, dependencies()), /complete image command/);
  await assert.rejects(verifySpokenImageJob({ ...request(command), requestedModel: 'GPT 2.6' }, dependencies()), /complete image command/);
});

test('defaults prefer exact GPT 2.6 Flare and only the verified Seedream 5.5 fallback', async () => {
  const normal = await verifySpokenImageJob(request(), dependencies());
  assert.equal(normal.model.id, primary.id);
  assert.equal(normal.fallback?.id, fallback.id);
  assert.equal(normal.usedFallback, false);
  const missing = await verifySpokenImageJob(request(), dependencies([fallback]));
  assert.equal(missing.model.id, fallback.id);
  assert.equal(missing.usedFallback, true);
  const explicit = phrase + ' using GPT 2.6';
  const flare = phrase + ' using GPT Image 2.6 Flare';
  assert.equal((await verifySpokenImageJob(request(flare), dependencies())).model.id, 'openai:gpt-image-2.6-flare');
  const sunburst = phrase + ' using GPT Image 2.6 Sunburst';
  await assert.rejects(verifySpokenImageJob(request(sunburst), dependencies()), /unavailable/);
  const resolved = await verifySpokenImageJob(request(explicit), dependencies());
  assert.equal(resolved.model.id, primary.id);
  assert.equal(resolved.fallback, undefined);
  await assert.rejects(verifySpokenImageJob(request(explicit), dependencies([fallback])), /unavailable/);
  const ambiguous = phrase + ' using Shared Model';
  await assert.rejects(verifySpokenImageJob(request(ambiguous), dependencies([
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

test('same confirmation uses one receipt across retries and conversation surfaces', () => {
  const confirmationId = '0ed0edc1-a43f-4885-81cc-246164be4f30';
  assert.equal(spokenImageJobId('owner', confirmationId), spokenImageJobId('owner', confirmationId));
  assert.notEqual(spokenImageJobId('other', confirmationId), spokenImageJobId('owner', confirmationId));
  assert.notEqual(spokenImageJobId('owner', '95133797-0d87-4cc8-8b43-31f4a2d014b1'), spokenImageJobId('owner', confirmationId));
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
    const jobId = spokenImageJobId('owner', '0ed0edc1-a43f-4885-81cc-246164be4f30');
    const persona = { jobId, owner: 'owner', personaId: 'rawan', verified };
    const agent = { jobId, owner: 'owner', conversationId: 'project', verified };
    const results = await Promise.all([claimSpokenImageMediaJob(database, persona), claimSpokenImageMediaJob(database, agent)]);
    assert.equal(results.filter(Boolean).length, 1);
    const one = (await pg.query('SELECT id FROM media_jobs')).rows;
    assert.deepEqual(one, [{ id: jobId }]);
    await pg.exec('DELETE FROM media_jobs');
    assert.equal(await claimSpokenImageMediaJob(database, agent), undefined);
    const approvedPrices = approvedSpokenPrices(verified, [{id: primary.id, credits: 7, name: 'untrusted'}], 8);
    const next = { ...agent, approvedPrices, jobId: spokenImageJobId('owner', '95133797-0d87-4cc8-8b43-31f4a2d014b1') };
    await pg.exec("ALTER TABLE media_jobs ADD CONSTRAINT fixture_failure CHECK (kind <> 'image')");
    await assert.rejects(claimSpokenImageMediaJob(database, next));
    await pg.exec('ALTER TABLE media_jobs DROP CONSTRAINT fixture_failure');
    const agentJob = await claimSpokenImageMediaJob(database, next);
    assert.equal(JSON.parse(agentJob.request).spokenConversationId, 'project');
    assert.equal(JSON.parse(agentJob.request).requestMode, 'studio');
    assert.deepEqual(JSON.parse(agentJob.request).spokenApprovedPrices, [{id: primary.id, credits: 7}]);
    assert.equal(agentJob.fallbackModelId, null);
    const chosen = await claimSpokenImageMediaJob(database, {
      ...persona, jobId: spokenImageJobId('owner', 'b736b84c-3394-446d-9244-75bdc1380355'), imageReviewModelId: 'openai/gpt-4.1-mini',
    });
    assert.equal(JSON.parse(chosen.request).imageReviewModelId, 'openai/gpt-4.1-mini');
    assert.equal(JSON.parse(chosen.request).imageModelId, verified.model.id);
    assert.throws(() => checkSpokenImageApproval(primary.id, 8, 8, JSON.parse(agentJob.request).spokenApprovedPrices), /price/i);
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
      ...dependencies(), catalog: async () => { throw new Error('Count rejection should occur before model lookup'); },
    }), /one image/);
  }
  assert.equal(spokenImageCommand('Generate one image of three birds by the sea').kind, 'image');
  assert.equal(spokenImageCommand('Generate 1 image of the sea').kind, 'image');
});

test('polite requests retain the reference and separate the final model', async () => {
  const prompt = 'yourself using your profile image as a reference, wearing a blue jacket';
  for (const prefix of ['Can you send me an image', 'Could you please make a picture', 'Generate an image']) {
    const turn = prefix + ' of ' + prompt + ' using Seedream 5.5' + (prefix === 'Generate an image' ? '.' : '?');
    const job = await verifySpokenImageJob(request(turn), dependencies());
    assert.equal(job.prompt, prompt);
    assert.equal(job.model.id, fallback.id);
  }
  assert.equal(request('Send me a photo of ' + prompt).requestedModel, null);
  assert.equal(request('Can you send me an image of you, the same profile image that you have, in a red jacket?').prompt, 'you, the same profile image that you have, in a red jacket');
  assert.deepEqual(spokenImageCommand('Could you send me two photos of the sea?'), { kind: 'clarify', reason: 'count' });
  for (const line of ['Can you send me an image?', 'Could you make an image of?', 'Can you explain how to generate an image?', 'Can you generate an image of a park and then post it?']) {
    assert.notEqual(spokenImageCommand(line).kind, 'image');
  }
});
