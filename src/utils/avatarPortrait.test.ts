import test from 'node:test';
import assert from 'node:assert/strict';
import {currentPortrait} from './avatarPortrait';

test('keep the chosen portrait across token rotation and never substitute another photo', () => {
  const base='https://example.org/storage/v1/object/sign/workspace-media/user/';
  const second=base+'second?token=new';
  const images=[base+'first',second];
  assert.equal(currentPortrait(images,''),images[0]);
  assert.equal(currentPortrait(images,base+'second?token=old'),second);
  assert.equal(currentPortrait(images,base+'removed'),'');
});
