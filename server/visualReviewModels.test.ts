import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudioFlashModel } from './directModelCatalog';
import { parseVisualReview } from './media-quality';
import { requireIdentityPass, VisualReviewError } from './personaIdentityPolicy';
import { selectReviewer, visualReviewModels, waveSpeedVisualReview } from './visualReviewModels';

const inventory = [getStudioFlashModel(), 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-image']
  .map(id => ({ id, methods: ['generateContent'] }));
const models = visualReviewModels(true, true, [...inventory, {id:'gemini-3.6-flash', methods:['embedContent']}]);
const imageOnly = selectReviewer(models, 'openai/gpt-4.1-mini', 'image');
const parts = [
  {text:'Inspect the two images.'},
  {inlineData:{ mimeType:'image/jpeg', data:'YQ==' }},
  {text:'Saved reference for Sample'},
  {inlineData:{ mimeType:'image/jpeg', data:'Yg==' }},
];
const match = JSON.stringify({
  observedParticipantCount: 1, countConfidence: 0.98,
  identities: [{ name: 'Sample', present: true, verdict: 'match', confidence: 0.95 }],
});

test('configured review models are distinct and support the selected media type', () => {
  assert.deepEqual(visualReviewModels(false, false), []);
  assert.equal(new Set(models.map(m=>m.id)).size, models.length);
  assert.equal(models.some(m => m.id.endsWith('-image')), false);
  assert.equal(selectReviewer(models, undefined, 'image').id, getStudioFlashModel());
  assert.equal(selectReviewer(models, 'gemini-3.1-flash-lite', 'video').provider, 'Google');
  assert.equal(selectReviewer(models, 'qwen/qwen3-vl-235b-a22b-instruct', 'image').provider, 'WaveSpeed');
  for (const id of ['', 'off', 'deepseek', null, false, {}, ['openai/gpt-4.1-mini'], 'https://external.invalid']) {
    assert.throws(() => selectReviewer(models, id, 'image'), VisualReviewError);
  }
  assert.throws(() => selectReviewer(models, imageOnly.id, 'video'), VisualReviewError);
  assert.throws(() => selectReviewer(visualReviewModels(true, false), imageOnly.id, 'image'), VisualReviewError);
  assert.throws(() => selectReviewer(visualReviewModels(false, true), undefined, 'image'), VisualReviewError);
});

test('review sends only the selected model a labeled result and reference in order', async () => {
  for (const reviewer of models.filter(m => m.provider === 'WaveSpeed')) {
    let calls = 0;
    const response = await waveSpeedVisualReview(reviewer, parts, 'fixture', async (url, init) => {
      calls++;
      assert.equal(url, 'https://llm.wavespeed.ai/v1/chat/completions');
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, reviewer.id);
      assert.equal(body.response_format.type, 'json_object');
      assert.deepEqual(body.messages[0].content, [
        {type:'text', text:parts[0].text},
        {type:'image_url', image_url:{url:'data:image/jpeg;base64,YQ=='}},
        {type:'text', text:parts[2].text},
        {type:'image_url', image_url:{url:'data:image/jpeg;base64,Yg=='}},
      ]);
      return Response.json({choices:[{finish_reason:'stop',message:{content:match}}]});
    });
    assert.equal(calls, 1);
    const report = parseVisualReview(response, ['Sample'], 1, {strictFidelity:false});
    assert.equal(report.status, 'passed');
    assert.doesNotThrow(() => requireIdentityPass(report));
  }
});

test('blocked, partial or malformed answers cannot approve an image or trigger a different reviewer', async () => {
  for (const [response, issue] of [
    [{error:{code:1200}}, 'blocked'],
    [{choices:[{finish_reason:'content_filter',message:{content:match}}]}, 'blocked'],
    [{choices:[{finish_reason:'stop',message:{refusal:'refused',content:match}}]}, 'blocked'],
    [{choices:[{finish_reason:'length',message:{content:match}}]}, 'incomplete'],
    [{choices:[{message:{content:match}}]}, 'interrupted'],
    [{choices:[{finish_reason:'stop',message:{content:'oops'}}]}, 'malformed'],
    [{choices:[{finish_reason:'stop',message:{content:''}}]}, 'empty'],
  ] as const) {
    let calls = 0;
    const result = await waveSpeedVisualReview(imageOnly, parts, 'fixture', async () => {
      calls++;
      return Response.json(response);
    });
    assert.equal(calls, 1);
    const report = parseVisualReview(result, ['Sample'], 1, {strictFidelity:false});
    assert.equal(report.reviewIssue, issue);
    assert.throws(() => requireIdentityPass(report), VisualReviewError);
  }
  await assert.rejects(waveSpeedVisualReview(imageOnly, parts, 'fixture', async () =>
    Response.json({choices:[{finish_reason:'stop',message:{content:match}}]}, {status:503})));
});
