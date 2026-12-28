import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarUpdate } from './personaMediaPersistence';

test('avatar edit preserves the approved generation anchor and normalizes signed image URLs', () => {
  const signed = 'https://example.supabase.co/storage/v1/object/sign/workspace-media/qa/image/new.jpg?token=temporary';
  assert.deepEqual(avatarUpdate(signed,'qa',{avatar:'old',referenceImage:'anchor'}), {avatar:'supabase-media://qa/image/new.jpg'});
});
test('legacy avatar-only personas keep their original face reference', () => {
  assert.deepEqual(avatarUpdate('supabase-media://qa/image/new.jpg','qa',{avatar:'old',referenceImage:null}), {avatar:'supabase-media://qa/image/new.jpg',referenceImage:'old'});
});
test('avatar changes reject temporary, foreign and non-image workspace media', () => {
  for (const image of ['',null,{},'blob:temp','supabase-media://other/image/photo.jpg','supabase-media://qa/audio/test.mp3','javascript:alert(1)'])
    assert.throws(()=>avatarUpdate(image,'qa',{avatar:'old',referenceImage:'anchor'}));
});
