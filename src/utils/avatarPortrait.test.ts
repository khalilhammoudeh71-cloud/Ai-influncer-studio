import test from 'node:test';
import assert from 'node:assert/strict';
import {currentPortrait, portraitOptions} from './avatarPortrait';

test('one choice per stored portrait with a playable URL, regardless of signing token', () => {
  const base = 'https://example.supabase.co/storage/v1/object/sign/workspace-media/user/';
  const a = base + 'first%20photo?token=1', b = base + 'second?token=1';
  const photos = portraitOptions([undefined, 'supabase-media://user/first photo', a, b, a, base + 'first%20photo?token=2']);
  assert.deepEqual(photos, [a, b]);
  assert.equal(currentPortrait(photos, 'supabase-media://user/first photo'), a);
  assert.equal(currentPortrait(photos, base+'second?token=old'), b);
});

test('distinct query-selected photos stay separate and a repeated upload appears once', () => {
  const first = 'https://example.org/view?photo=1', second = 'https://example.org/view?photo=2';
  const upload = 'data:image/png;base64,abcd';
  assert.deepEqual(portraitOptions([upload, first, second, upload, null, '']), [upload, first, second]);
});

test('keep the chosen portrait across token rotation and never substitute another photo', () => {
  const base='https://example.org/storage/v1/object/sign/workspace-media/user/';
  const second=base+'second?token=new';
  const images=[base+'first',second];
  assert.equal(currentPortrait(images,''),images[0]);
  assert.equal(currentPortrait(images,base+'second?token=old'),second);
  assert.equal(currentPortrait(images,base+'removed'),'');
});
