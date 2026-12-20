import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directImageModels, getDirectImageModel, directImageOptions, shouldUseAdultImageFallback } from './openai-image-models';

test('an explicit OpenAI selection cannot be switched by a broad adult-word classifier', () => {
  assert.equal(shouldUseAdultImageFallback('openai:gpt-image-2.5-sunburst', true), false);
  assert.equal(shouldUseAdultImageFallback('openai:gpt-image-2.5-flare', true), false);
  assert.equal(shouldUseAdultImageFallback('google:nano-banana-pro', false), false);
  assert.equal(shouldUseAdultImageFallback('google:nano-banana-pro', true), true);
});

test('Sunburst uses the tested high-quality portrait settings without legacy aspect stretching', () => {
  assert.deepEqual(directImageOptions('openai:gpt-image-2.5-sunburst', '2:3'), {quality:'high',size:'1024x1536'});
  assert.deepEqual(directImageOptions('openai:gpt-image-2.5-sunburst', '16:9'), {quality:'high',size:'1536x1024'});
  assert.deepEqual(directImageOptions('openai:gpt-image-2.5-sunburst', '1:1'), {quality:'high',size:'1024x1024'});
});

test('both 2.5 choices resolve to their exact provider ID and support references', () => {
  for (const suffix of ['flare', 'sunburst']) {
    const id = `openai:gpt-image-2.5-${suffix}`;
    const model = directImageModels().find(m => m.id === id);
    assert.ok(model?.hasReferenceImage && model.hasEditVariant);
    assert.equal(getDirectImageModel(id)?.apiModel, `gpt-image-2.5-${suffix}`);
  }
});
test('GPT Image 2.6 Flare is cataloged with its exact API identifier and reference support', () => {
  const model = directImageModels().find(candidate => candidate.id === 'openai:gpt-image-2.6-flare');
  assert.equal(model?.apiModel, 'gpt-image-2.6-flare');
  assert.ok(model?.hasReferenceImage && model.hasEditVariant);
});

test('unknown models cannot silently resolve to GPT Image 2', () => {
  assert.equal(getDirectImageModel('openai:gpt-image-2.5'), undefined);
  assert.equal(getDirectImageModel('wavespeed:gpt-image-2'), undefined);
  assert.equal(getDirectImageModel('openai:gpt-image-2')?.apiModel, 'gpt-image-2');
});

import {directImageEstimate} from './openai-image-models';
import {quoteCredits} from './studioBilling';

test('direct image catalog and credit quotes use the same per-variant estimate',()=>{
  const catalog=directImageModels();
  for(const [id,cost,credits] of [
    ['openai:gpt-image-2.5-sunburst',0.05,8],
    ['openai:gpt-image-2.6-flare',0.04,7],
  ] as const){
    assert.equal(catalog.find(m=>m.id===id)?.price,cost);
    assert.equal(directImageEstimate(id),cost);
    assert.equal(quoteCredits('image',cost,1,id),credits);
    assert.equal(quoteCredits('image',cost,3,id),3*credits);
  }
  assert.equal(directImageEstimate('openai:gpt-image-2'),0.04);
});
