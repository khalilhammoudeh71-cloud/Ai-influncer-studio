import test from 'node:test';
import assert from 'node:assert/strict';
import { onVideoAdvancing } from './videoReady';

function fakeVideo() {
  const video = Object.assign(new EventTarget(), {
    videoWidth: 320, videoHeight: 480, readyState: 2, currentTime: 0,
  });
  return video as unknown as HTMLVideoElement;
}

function frameVideo() {
  const video = fakeVideo();
  const callbacks = new Map<number, VideoFrameRequestCallback>();
  let id = 0;
  video.requestVideoFrameCallback = (callback) => {
    callbacks.set(++id, callback);
    return id;
  };
  video.cancelVideoFrameCallback = (handle) => { callbacks.delete(handle); };
  function present(mediaTime: number) {
    for (const [handle, callback] of [...callbacks]) {
      callbacks.delete(handle);
      callback(performance.now(), { mediaTime } as VideoFrameCallbackMetadata);
    }
  }
  return { video, present, callbacks };
}

test('wait for advancing video even if the audio clock is already running', () => {
  const { video, present, callbacks } = frameVideo();
  let starts = 0;
  onVideoAdvancing(video, () => starts++);
  video.currentTime = 5;
  video.dispatchEvent(new Event('timeupdate'));
  present(0);
  present(0);
  assert.equal(starts, 0);
  present(0.04);
  assert.equal(starts, 1);
  assert.equal(callbacks.size, 0);
});

test('stopping while waiting for the second frame cannot start a stale greeting', () => {
  const { video, present, callbacks } = frameVideo();
  const cancel = onVideoAdvancing(video, () => assert.fail('should not start'));
  present(0);
  cancel();
  assert.equal(callbacks.size, 0);
  present(0.04);
});

test('legacy browsers require loaded video with dimensions and an advancing clock', () => {
  const video = fakeVideo();
  let starts = 0;
  const tick = (time: number) => {
    video.currentTime = time;
    video.dispatchEvent(new Event('timeupdate'));
  };
  Object.assign(video, { videoWidth: 0 });
  onVideoAdvancing(video, () => starts++);
  tick(0.1);
  tick(0.2);
  Object.assign(video, { videoWidth: 320 });
  tick(0.3);
  assert.equal(starts, 0);
  tick(0.4);
  tick(0.5);
  assert.equal(starts, 1);
  const cancel = onVideoAdvancing(video, () => assert.fail('should not restart'));
  cancel();
  tick(0.6);
  tick(0.7);
});
