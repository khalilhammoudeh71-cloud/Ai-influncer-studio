import test from 'node:test';
import assert from 'node:assert/strict';
import { audioAvatarModel, buildAudioAvatarRequest, buildSyncRequest } from './audioAvatarRequest';

test('legacy photo-avatar callers retain their supplied voice through audio-driven animation',()=>{
  assert.equal(audioAvatarModel(), 'wavespeed-ai/infinitetalk');
  assert.equal(audioAvatarModel('wavespeed-ai/ai-talking-photos'),'wavespeed-ai/infinitetalk');
  assert.equal(audioAvatarModel('wavespeed-ai/multitalk'),'wavespeed-ai/multitalk');
});
test('the InfiniteTalk contract sends the verified image and exact audio using provider field names',()=>{
  const {prompt, seed, ...request}=buildAudioAvatarRequest('data:image/jpeg;base64,verified','data:audio/wav;base64,voice');
  assert.match(prompt || '',/original head angle and gaze/);
  assert.match(prompt || '',/natural lip and jaw movement/);
  assert.equal(seed,27);
  assert.deepEqual(request,{
    image:'data:image/jpeg;base64,verified',audio:'data:audio/wav;base64,voice',resolution:'720p'
  });
  assert.throws(()=>buildAudioAvatarRequest('', 'audio'),/image/);
  assert.throws(()=>buildAudioAvatarRequest('image', ''),/audio/);
});
test('preserves standard resolution when requested and maps legacy selectors',()=>{
  assert.deepEqual(buildAudioAvatarRequest('image','audio','wavespeed-ai/infinitetalk-480p'),{image:'image',audio:'audio',resolution:'480p'});
  assert.equal(audioAvatarModel('wavespeed'),audioAvatarModel());
});
test('Sync preserves the clip and uploads the exact voice',async()=>{
  const input=await buildSyncRequest('https://example.org/v.mp4','data:audio/wav;base64,YWJj',async blob=>{
    assert.equal(await blob.text(),'abc');
    assert.equal(blob.type,'audio/wav');
    return 'https://example.org/a.wav';
  });
  assert.deepEqual(input,{video_url:'https://example.org/v.mp4',audio_url:'https://example.org/a.wav',sync_mode:'cut_off'});
  await assert.rejects(buildSyncRequest('blob:invalid',input.audio_url,async()=>''),/video/);
});
test('conversation portraits listen during silence without changing regular avatars',()=>{
  assert.match(buildAudioAvatarRequest('photo','speech',undefined,true).prompt||'',/closed lips/);
  assert.doesNotMatch(buildAudioAvatarRequest('photo','speech').prompt||'',/closed lips/);
});
