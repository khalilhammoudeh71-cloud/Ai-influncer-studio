import assert from 'node:assert/strict';
import test from 'node:test';
import { compatibleVideoModels, videoSettings, videoSourceType, videoSourceReady } from './videoCreation';

test('video source selects a compatible model even when a different model is first', () => {
  const models = ['text-to-video', 'image-to-video', 'video-to-video'].map(type => ({id:type, type}));
  assert.deepEqual(compatibleVideoModels(models, videoSourceType('edit', true)), [models[2]]);
  assert.deepEqual(compatibleVideoModels(models, videoSourceType('extend', false)), [models[1]]);
  assert.deepEqual(compatibleVideoModels(models, videoSourceType('generate', true)), [models[1]]);
  assert.deepEqual(compatibleVideoModels(models, videoSourceType('generate', false)), [models[0]]);
  assert.deepEqual(compatibleVideoModels(models.slice(0,1), 'video-to-video'), []);
});

test('unsupported settings never reach the video request and displayed options round trip', () => {
  const limited = videoSettings('Google', '4:3', '4k');
  assert.equal(limited.selectedVideoAspectRatio, '16:9');
  assert.equal(limited.selectedVideoResolution, '720p');
  for (const provider of ['Google', 'WaveSpeed']) {
    const options = videoSettings(provider, '', '');
    for (const {value} of options.videoAspectRatioOptions)
      assert.equal(videoSettings(provider, value, '').selectedVideoAspectRatio, value);
    for (const {value} of options.videoResolutionOptions)
      assert.equal(videoSettings(provider, '', value).selectedVideoResolution, value);
  }
});

test('editing requires a source video while extension can reuse the latest result', () => {
  assert.equal(videoSourceReady('extend', false, false, false, true, false), true);
  assert.equal(videoSourceReady('extend', false, false, false, false, true), false);
  assert.equal(videoSourceReady('edit', false, false, false, true, true), false);
  assert.equal(videoSourceReady('edit', false, false, true, false, false), true);
});

test('generation checks the media required by the selected model', () => {
  assert.equal(videoSourceReady('generate', false, false, false, false, false), true);
  assert.equal(videoSourceReady('generate', false, true, false, true, true), false);
  assert.equal(videoSourceReady('generate', true, false, true, true, false), false);
  assert.equal(videoSourceReady('generate', true, false, false, false, true), true);
});
