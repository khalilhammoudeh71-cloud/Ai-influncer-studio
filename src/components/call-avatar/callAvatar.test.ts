import { AvatarClock } from './avatarClock';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitWindow, resizeWindow } from './windowSize';
import { quiet, speechPose, easePose } from './motion';
import { createExpression } from './expression';
import { shapes } from './performance.json';
import { agentCallFace, callPhoto, callPortraits } from './portraits';

test('floating avatar begins near the right edge and grows from its lower left grip', () => {
  const view = { width: 1376, height: 1032 };
  const rect = fitWindow(view);
  assert.equal(rect.x + rect.width, view.width - 16);
  assert.equal(rect.y * 2 + rect.height, view.height);
  const larger = resizeWindow(view, rect, rect.width + 80);
  assert.equal(larger.x + larger.width, rect.x + rect.width);
  assert.equal(larger.y, rect.y);
  assert.equal(larger.width, rect.width + 80);
  assert.deepEqual(resizeWindow(view, larger, rect.width), rect);
});

test('size and position stay inside a smaller screen or above a software keyboard', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [390, 250],
    [719, 705],
    [1440, 900],
  ]) {
    const view = { width, height };
    for (const desired of [
      { x: -700, y: 1600, width: 5 },
      { x: 1888, y: -32, width: 4096 },
    ]) {
      const r = fitWindow(view, desired);
      assert.ok(r.x >= 8 && r.x + r.width <= width - 8);
      assert.ok(r.y >= 8 && r.y + r.height <= height - 8);
      assert.ok(Math.abs(r.width - r.height * 0.6) < 1);
      assert.ok(r.width >= r.min && r.width <= r.max);
    }
  }
});

test('saved widths can be restored without saving a previous screen position', () => {
  const view = { width: 1400, height: 1080 };
  assert.equal(fitWindow(view, { width: 572 }).width, 572);
  assert.equal(fitWindow(view, { width: 572 }).x, 812);
  assert.equal(fitWindow({ width: 380, height: 810 }, { width: 572 }).width, 364);
});

test('start with the main photograph and never fall back to a different person', () => {
  assert.deepEqual(callPortraits({ referenceImage: 'main', avatar: 'other' }), ['main', 'other']);
  assert.deepEqual(callPortraits(undefined, true), ['/sample_persona_portrait.jpg']);
  assert.deepEqual(callPortraits(undefined), []);
  assert.deepEqual(callPortraits({ avatar: 'unapproved', identityReferences: [] }, true), []);
  const refs = {
    referenceImage: 'main',
    identityReferences: [
      { image: 'main', view: 'three-quarter' as const, approved: true },
      { image: 'second', view: 'front' as const, approved: true },
      { image: 'other', view: 'front' as const, approved: false },
    ],
  };
  assert.deepEqual(callPortraits(refs), ['main', 'second']);
  refs.identityReferences[0].approved = false;
  assert.deepEqual(callPortraits(refs), ['second']);
});

test('the next call and linked preview follow a new primary even with the same persona ID', () => {
  const previous = { id: 'p', name: 'P', referenceImage: 'old', avatar: 'old' };
  const changed = {
    ...previous, referenceImage: 'new',
    identityReferences: [
      { image: 'old', view: 'front' as const, approved: true },
      { image: 'new', view: 'three-quarter' as const, approved: true },
    ],
  };
  assert.equal(callPhoto(previous), 'old');
  assert.equal(callPhoto(changed), 'new');
  assert.equal(callPhoto(agentCallFace('', changed), true), 'new');
  assert.equal(callPhoto(agentCallFace('custom', changed), true), 'custom');
  changed.identityReferences[1].approved = false;
  assert.equal(callPhoto(changed), undefined, 'never send an older photo in place of the primary');
});

test('silence and closed lips override the spectral fallback', () => {
  assert.deepEqual(speechPose(0, { aa: 1 }, 1, 0), quiet);
  const closed = speechPose(0.17, { PP: 0.65 }, 1, 0);
  assert.equal(closed.open, 0);
  assert.equal(closed.seal, 1);
  assert.ok(closed.voice > 0);
  assert.ok(speechPose(0.17, {}, 1, 0).open > 0.4);
});

test('distinct vowels and lip contacts follow the spoken sounds', () => {
  const pose = (name: string) => speechPose(0.16, { [name]: 0.65 }, 0, 0);
  assert.ok(pose('aa').open > pose('I').open);
  assert.ok(pose('O').round > pose('E').round);
  assert.ok(pose('E').wide > pose('U').wide);
  assert.ok(pose('FF').bite > 0.8);
  assert.ok(easePose(pose('aa'), quiet, 160).open < 0.01);
});

test('floating windows use the photo ratio without reserving black bars for controls', () => {
  for (const photoAspect of [9 / 16, 0.75, 1, 16 / 9]) {
    const view = { width: 1160, height: 840, photoAspect };
    const r = fitWindow(view);
    const big = resizeWindow(view, r, r.max);
    for (const p of [r, big]) {
      assert.ok(Math.abs(p.height * photoAspect - p.width) < 1);
      assert.ok(p.x >= 8 && p.y >= 8 && p.y + p.height <= view.height - 8);
    }
    const rotated = fitWindow({ width: 740, height: 332, photoAspect }, big);
    assert.ok(rotated.height <= 316 && rotated.width >= 156);
  }
});

test('measured 3D expressions move the chin, cheeks and brows independently of mouth contacts', () => {
  assert.equal(shapes.length, 468);
  assert.ok(shapes.every((p) => p.length === 12 && p.every(Number.isFinite)));
  assert.ok(shapes[152][1] > 1000);
  assert.ok(shapes[50][6] !== 0);
  assert.ok(shapes[105][10] < -90);
  const animated = createExpression();
  const talking = speechPose(0.09, { E: 0.65 }, 0, 1);
  const poses = Array.from({ length: 1100 }, (_, i) => animated(i % 36 < 30 ? talking : quiet, i / 60));
  const range = (values: number[]) => Math.max(...values) - Math.min(...values);
  assert.ok(range(poses.map((p) => p.roll)) > 0.14);
  assert.ok(range(poses.map((p) => p.y)) > 0.09);
  assert.ok(range(poses.map((p) => p.brow)) > 0.45);
  assert.ok(poses.some((p) => p.blink > 0.9));
  assert.ok(
    poses.every(
      (p, i) =>
        Object.values(p).every(Number.isFinite) && (!i || Math.abs(p.roll - poses[i - 1].roll) < 0.024),
    ),
  );
});

test('reduced motion disables head and eye gestures while maintaining speech', () => {
  const animate = createExpression();
  for (let i = 0; i < 130; i++) {
    const frame = animate(speechPose(0.1, { E: 1 }, 0.4, 0.2), i / 30, true);
    for (const v of [
      frame.roll,
      frame.yaw,
      frame.x,
      frame.y,
      frame.brow,
      frame.blink,
      frame.gaze,
      frame.shoulder,
    ])
      assert.ok(Math.abs(v) < 1e-6);
    assert.ok(frame.speaking > 0);
  }
});

test('Studio transfers the frame loop to the floating document even when the main window never ticks', () => {
  function frames() {
    let id = 0;
    const queue = new Map<number, FrameRequestCallback>();
    const host = {
      requestAnimationFrame(cb: FrameRequestCallback) {
        queue.set(++id, cb);
        return id;
      },
      cancelAnimationFrame(id: number) {
        queue.delete(id);
      },
    } as Window;
    return {
      host,
      count: () => queue.size,
      tick: () => {
        const step = queue.get(id)!;
        queue.delete(id);
        step(performance.now());
      },
    };
  }
  const main = frames(),
    popup = frames();
  const clock = new AvatarClock(main.host);
  let rendered = 0;
  clock.start(() => rendered++);
  clock.move(popup.host);
  assert.equal(main.count(), 0);
  popup.tick();
  popup.tick();
  assert.equal(rendered, 2);
  clock.move(undefined);
  assert.equal(popup.count(), 0);
  main.tick();
  assert.equal(rendered, 3);
  clock.stop();
  assert.equal(main.count(), 0);
});

test('rotating a signed URL cannot silently switch the main portrait to a tighter face crop', () => {
  const path = 'https://studio.invalid/storage/v1/object/sign/workspace-media/portrait.jpg';
  const main = path + '?token=renewed';
  const refs = {
    referenceImage: path + '?token=stale',
    identityReferences: [
      { image: main, view: 'three-quarter' as const, approved: true },
      { image: 'close-up', view: 'front' as const, approved: true },
    ],
  };
  assert.equal(callPortraits(refs)[0], main);
});

test('a custom Super Agent portrait survives switching personas and never changes their own photos', () => {
  const a = { id: 'a', name: 'A', referenceImage: 'first' };
  const b = { id: 'b', name: 'B', avatar: 'second' };
  for (const selected of [a, b, undefined]) {
    const agent = agentCallFace('my-upload', selected);
    assert.deepEqual(callPortraits(agent, true), ['my-upload']);
    assert.equal(agent?.id, 'super-agent-photo');
  }
  assert.deepEqual(callPortraits(a), ['first']);
  assert.deepEqual(callPortraits(b), ['second']);
});

test('reset follows the selected persona, respects reference approvals and restores the default without one', () => {
  const selected = { id: 'a', name: 'A', referenceImage: 'original' };
  assert.equal(agentCallFace('', selected), selected);
  assert.deepEqual(callPortraits(agentCallFace('', { ...selected, identityReferences: [] }), true), []);
  for (const empty of [undefined, { id: 'empty', name: '' }]) {
    assert.deepEqual(callPortraits(agentCallFace('', empty), true), ['/sample_persona_portrait.jpg']);
  }
});
