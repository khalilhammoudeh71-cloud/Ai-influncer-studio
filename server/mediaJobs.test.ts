import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fallbackModelForJob,
  isMediaJobStale,
  isRetryableMediaJobFailure,
  publicMediaJob,
  summarizeMediaJobRequest,
  mediaJobLibraryAssets,
} from './mediaJobs';

test('summarizes media requests without exposing stored binary inputs', () => {
  assert.equal(summarizeMediaJobRequest({ prompt: 'A beach portrait', sourceImage: 'data:image/png;base64,secret' }), 'A beach portrait');
});

test('allows transient provider failures to use a fallback but not policy or billing failures', () => {
  assert.equal(isRetryableMediaJobFailure(504, 'Provider timed out'), true);
  assert.equal(isRetryableMediaJobFailure(429, 'Busy'), true);
  assert.equal(isRetryableMediaJobFailure(403, 'Insufficient credits'), false);
  assert.equal(isRetryableMediaJobFailure(500, 'Content filter rejected request'), false);
});

test('chooses a different configured fallback for image, video, edit, and upscale jobs', () => {
  assert.match(fallbackModelForJob('image', 'wavespeed:bytedance/seedream-v5.0-pro') || '', /qwen-3\.0-pro/);
  assert.match(fallbackModelForJob('video', 'wavespeed-i2v:alibaba/wan-3.0/image-to-video') || '', /wan-2\.2/);
  assert.match(fallbackModelForJob('edit', 'wavespeed-edit:bytedance/seedream-v5.0-pro/edit') || '', /qwen-3\.0-pro/);
  assert.equal(fallbackModelForJob('upscale', 'wavespeed-upscale:topaz'), 'runware:upscale');
  assert.equal(fallbackModelForJob('upscale', 'runware:upscale'), null);
  assert.equal(fallbackModelForJob('avatar', 'wavespeed-ai/ai-talking-photos'), null);
});

test('presents abandoned running work as awaiting automatic recovery', () => {
  const old = new Date(Date.now() - 13 * 60 * 1000);
  assert.equal(isMediaJobStale(old), true);
  const job = publicMediaJob({
    id: 'job-1',
    kind: 'video',
    status: 'running',
    request: JSON.stringify({ prompt: 'Walk on the beach', sourceImage: 'private-data' }),
    createdAt: old,
    updatedAt: old,
  });
  assert.equal(job.status, 'running');
  assert.equal(job.isStale, true);
  assert.equal(job.summary, 'Walk on the beach');
  assert.equal(job.stage, 'Waiting for recovery');
  assert.equal(job.error, null);
});

test('preserves account-scoped Library photos for chat and Studio, including all image variations', () => {
  const assets = mediaJobLibraryAssets('job-1', 'persona-1', 'image', {
    prompt: 'window portrait',
  }, {
    url: 'https://example.com/result.jpg',
    model: 'Seedream 5.0 Pro',
  });
  assert.equal(assets.length, 1);
  assert.equal(assets[0].clientId, 'media-job-job-1-0');
  assert.equal(assets[0].personaClientId, 'persona-1');
  assert.equal(assets[0].mediaType, 'image');
  const studio=mediaJobLibraryAssets('job-2', null, 'image', {requestMode:'studio'}, {
    images:[{imageUrl:'https://example.com/1.jpg'},{imageUrl:'https://example.com/2.jpg'}],
  });
  assert.deepEqual(studio.map(a=>[a.clientId,a.personaClientId]),[['media-job-job-2-0','none'],['media-job-job-2-1','none']]);
  assert.equal(mediaJobLibraryAssets('job-3','p1','edit',{requestMode:'studio'},{url:'https://example.com/edit.png'}).length,1);
  assert.equal(mediaJobLibraryAssets('job-4','p1','video',{requestMode:'studio'},{url:'https://example.com/video.mp4'}).length,0);
  assert.equal(mediaJobLibraryAssets('job-5','p1','image',{requestMode:'studio'},{}).length,0);
});

test('single photo response sends one copy and keeps the stored job intact',()=>{
  const url='data:image/png;base64,'+'A'.repeat(2594550);
  const date=new Date();
  const job={id:'portrait',kind:'image',status:'succeeded',request:'{}',createdAt:date,updatedAt:date,result:JSON.stringify({url,imageUrl:url})};
  const view=publicMediaJob(job);
  assert.deepEqual(view.result,{url});
  assert.ok(JSON.stringify(view).length<3_000_000);
  assert.equal(JSON.parse(job.result).imageUrl,url);
});
test('paid edits survive a heartbeat gap through the full function lifetime',()=>{
  const time=new Date();
  assert.equal(isMediaJobStale(time,+time+301000,'edit'),false);
  assert.equal(isMediaJobStale(time,+time+330000,'edit'),true);
  assert.equal(isMediaJobStale(time,+time+90000,'video'),true);
});

test('avatar checkpoints stay private until replaced by the finished video', () => {
  const row = {id:'avatar',kind:'avatar',request:'{}',createdAt:new Date(),updatedAt:new Date(),
    result:JSON.stringify({avatarRender:{id:'private',reservation:{id:'reserved'}}})};
  for (const status of ['running','queued','failed','canceled']) {
    assert.equal(publicMediaJob({...row,status}).result,null);
  }
  assert.deepEqual(publicMediaJob({...row,status:'succeeded',result:'{"url":"video"}'}).result,{url:'video'});
});

test('a finished talking avatar becomes a Library video without a post-render quality report', () => {
  const output = {url:'https://example.com/clip.mp4',model:'InfiniteTalk',sceneVerified:true};
  const job = publicMediaJob({id:'a',kind:'avatar',status:'succeeded',request:'{}',personaClientId:'p',
    createdAt:new Date(),updatedAt:new Date(),result:JSON.stringify(output)});
  assert.deepEqual(job.result, output);
  assert.equal(job.avatarReview, undefined);
  const assets = mediaJobLibraryAssets('a','p','avatar',{script:'Hello'},job.result);
  assert.deepEqual(assets.map(a => [a.clientId,a.personaClientId,a.url,a.mediaType]), [['media-job-a-0','p',output.url,'video']]);
});

test('legacy avatar previews can still be recovered without exposing worker or billing details',()=>{
  const row={id:'x',kind:'avatar',status:'failed',request:'{}',createdAt:new Date(),updatedAt:new Date(),
    result:JSON.stringify({avatarRender:{id:'hidden',reservation:{id:'private'},reviewUrl:'https://example.com/clip.mp4'}})};
  const job=publicMediaJob(row);
  assert.equal(job.result,null);
  assert.equal(job.avatarReview?.url,'https://example.com/clip.mp4');
  assert.doesNotMatch(JSON.stringify(job),/private|hidden/);
  assert.equal(publicMediaJob({...row,status:'running'}).avatarReview,undefined);
});

test('conversation performance tracks stay in Jobs without automatic library copies',()=>{
  assert.deepEqual(mediaJobLibraryAssets('conversation-job','p1','avatar',
    {requestMode:'studio',expression:'conversation'},{url:'https://example.com/performance.mp4'}),[]);
});
