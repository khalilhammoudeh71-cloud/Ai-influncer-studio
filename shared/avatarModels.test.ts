import {test} from 'node:test';
import assert from 'node:assert/strict';
import {INFINITE_HD,INFINITE_SD,SYNC_LIPSYNC,avatarAudioPolicy,avatarAudioError} from './avatarModels';

test('InfiniteTalk and MultiTalk accept one recorded or uploaded track through ten minutes',()=>{
  for(const id of [INFINITE_HD,INFINITE_SD,INFINITE_HD+'/video-to-video','wavespeed-ai/multitalk']){
    assert.deepEqual(avatarAudioPolicy(id),{files:1,recording:true,min:undefined,max:600});
    assert.equal(avatarAudioError(id,0.8),'');
    assert.equal(avatarAudioError(id,600),'');
    assert.match(avatarAudioError(id,601),/10 minutes/);
  }
});
test('switching to a Kling-backed route enforces its input minimum independently of billing',()=>{
  for(const id of ['kwaivgi/kling-lipsync/audio-to-video','pixverse','veed2']){
    assert.match(avatarAudioError(id,1.9),/2 seconds/);
    assert.equal(avatarAudioError(id,2),'');
  }
});
test('unpublished bounds stay unset and empty audio is rejected',()=>{
  for(const id of [SYNC_LIPSYNC,'bytedance/lipsync/audio-to-video','heygen','veed']){
    assert.deepEqual(avatarAudioPolicy(id),{files:1,recording:true,min:undefined,max:undefined});
    for(const invalid of [0,NaN,Infinity])assert.ok(avatarAudioError(id,invalid));
  }
});
