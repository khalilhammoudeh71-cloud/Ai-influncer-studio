import test from 'node:test';
import assert from 'node:assert/strict';
import { delayPicture } from './pictureDelay';

test('delay only the picture, discard old frames on reset and drain the last frame', () => {
  let frame: VideoFrameRequestCallback | undefined;
  let marker = 0, presented = 0;
  let removed = false;
  const timers = new Map<number, { run: () => void; after: number }>();
  const win = {
    setTimeout(run: () => void, after: number) {
      timers.set(marker, { run, after });
      return marker;
    },
    clearTimeout(id: number) { timers.delete(id); },
    performance: { now: () => marker * 40 },
  };
  const doc = {
    defaultView: win,
    createElement() {
      const canvas = {
        pixel: 0,
        setAttribute() {},
        getContext: () => ({ drawImage(source: { pixel: number }) {
          canvas.pixel = source.pixel;
          if ('hidden' in canvas) presented = canvas.pixel;
        } }),
        remove() { removed = true; },
      };
      return canvas;
    },
  };
  const video = {
    ownerDocument: doc, videoWidth: 480, videoHeight: 720, className: '',
    get pixel() { return marker; },
    after() {},
    requestVideoFrameCallback(cb: VideoFrameRequestCallback) { frame = cb; return 1; },
    cancelVideoFrameCallback() { frame = undefined; },
  } as unknown as HTMLVideoElement;
  const next = () => {
    marker++;
    frame?.(marker * 40, {expectedDisplayTime: marker * 40} as VideoFrameCallbackMetadata);
  };
  const picture = delayPicture(video);
  picture.set(0);
  assert.equal(frame, undefined);
  picture.set(60);
  next();
  next();
  assert.equal(presented, 1);
  assert.equal(timers.get(2)?.after, 60);
  assert.equal(picture.paintedAt(80),undefined);
  marker=4;
  timers.get(2)?.run();
  assert.equal(presented, 2);
  assert.equal(picture.paintedAt(80),160);
  marker=2;
  next();
  picture.set(0);
  assert.equal(picture.paintedAt(80),undefined);
  assert.equal(timers.has(3), false);
  assert.equal(removed, true);
  assert.equal(frame, undefined);
  picture.set(30);
  next();
  picture.close();
  assert.equal(frame, undefined);
});

test('phrase adjustments keep frames in flight and ease the video in both directions', () => {
  let frame: VideoFrameRequestCallback;
  const pending = new Map<number,number>();
  let id = 0;
  const win = {
    setTimeout(_: unknown, after: number) { pending.set(++id, after); return id; },
    clearTimeout(i: number) { pending.delete(i); },
    performance: { now: () => id * 40 },
  };
  const video = {
    ownerDocument: { defaultView: win, createElement: () => ({
      setAttribute() {}, remove() {}, getContext: () => ({drawImage() {}}),
    }) },
    videoWidth: 600, videoHeight: 920, className: '', after() {},
    requestVideoFrameCallback(cb: VideoFrameRequestCallback) { frame = cb; return 1; },
    cancelVideoFrameCallback() {},
  } as unknown as HTMLVideoElement;
  const picture = delayPicture(video);
  const next = () => frame(id * 40, {expectedDisplayTime: id * 40} as VideoFrameCallbackMetadata);
  picture.set(140);
  next();
  picture.easeTo(90);
  next();
  next();
  picture.easeTo(190);
  next();
  assert.equal(pending.size, 4);
  const [first,second,third,fourth] = pending.values();
  assert.equal(first,140);
  assert.ok(second < first && third < second && fourth > third);
  assert.ok(second >= 132 && fourth - third <= 8);
  picture.set(60);
  assert.equal(pending.size, 0);
  next();
  assert.equal(pending.get(5), 60);
  picture.close();
  assert.equal(pending.size, 0);
});
