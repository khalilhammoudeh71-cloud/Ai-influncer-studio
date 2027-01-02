import test from 'node:test';
import assert from 'node:assert/strict';
import { renderStoryVideo, type StoryClip } from './storySequence';

function setup() {
  const controller = new AbortController();
  const sources: (string | undefined)[] = [];
  const job = {
    descriptions: ['walk', 'turn'], source: 'portrait', clips: [] as StoryClip[],
    signal: controller.signal, onStart() {}, onClip() {},
    async generate(_prompt:string, source?:string) {
      sources.push(source);
      return { videoUrl: 'clip' + sources.length };
    },
    async frame(_url: string) {return 'final-frame';},
  };
  return {controller, sources, job};
}

test('a failed frame stops the next charge and retry reuses the completed clip', async () => {
  const {sources, job} = setup();
  await assert.rejects(renderStoryVideo({...job, frame: async () => ''}), /last frame/);
  assert.deepEqual(sources, ['portrait']);
  assert.deepEqual(await renderStoryVideo(job), ['clip1', 'clip2']);
  assert.deepEqual(sources, ['portrait', 'final-frame']);
});

test('closing the editor during extraction prevents later generations', async () => {
  const {controller, sources, job} = setup();
  await assert.rejects(renderStoryVideo({...job, frame: async () => {
    controller.abort();
    return 'unused';
  }}), {name: 'AbortError'});
  assert.deepEqual(sources, ['portrait']);
});
