import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCreationBrief } from './creationBrief';

const inputs = {
  imagePrompt: 'portrait', videoPrompt: 'dancing', avatarScript: 'welcome',
  selectedAspectRatio: '1:1', requestedRatio: '16:9', applied: '',
};
const brief = {kind: 'image', prompt: 'lamp', title: 'Photo', description: ''} as const;

test('revisiting a creation request preserves edits to the draft', () => {
  const first = applyCreationBrief(inputs, brief);
  assert.equal(first.imagePrompt, 'lamp');
  const edited = {...first, imagePrompt: 'desk lamp'};
  assert.equal(applyCreationBrief(edited, {...brief}), edited);
  assert.equal(applyCreationBrief(edited), edited);
});

test('video and talking-avatar requests preserve other prompts and independent ratios', () => {
  const video = applyCreationBrief(inputs, {...brief, kind: 'video', prompt: 'walking', aspectRatio: '9:16'});
  const avatar = applyCreationBrief(video, {...brief, kind: 'talking-avatar', prompt: 'hello'});
  assert.equal(avatar.videoPrompt, 'walking');
  assert.equal(avatar.avatarScript, 'hello');
  assert.equal(avatar.imagePrompt, inputs.imagePrompt);
  assert.equal(avatar.requestedRatio, '9:16');
  assert.equal(avatar.selectedAspectRatio, inputs.selectedAspectRatio);
});
