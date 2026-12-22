import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portraitSource} from './portraitSource';
import {groupReferences} from '../../server/groupReferences';

test('saved reference resolves before mixing it with an upload', async () => {
  const image = await portraitSource(['supabase-media://one'], async value => value.replace('supabase-media://','https://photos.example/'));
  const guest = 'data:image/jpeg;base64,YWJj';
  assert.deepEqual(groupReferences([{name:'Saved',image},{name:'Guest',image:guest}])?.images,['https://photos.example/one',guest]);
});
test('uses a saved avatar when a reference cannot open and fails closed otherwise', async () => {
  const avatar = 'https://photos.example/avatar';
  assert.equal(await portraitSource(['supabase-media://missing',avatar],async x=>x),avatar);
  await assert.rejects(portraitSource(['supabase-media://missing','file:///private'],async x=>x), /saved portrait/);
});
