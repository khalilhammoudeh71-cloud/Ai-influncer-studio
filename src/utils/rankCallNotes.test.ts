import assert from 'node:assert/strict';
import test from 'node:test';
import { rankCallNotes } from './rankCallNotes';

test('explicit pins and caller topic outrank generic defaults and assistant suggestions', () => {
  const notes = ['Generic','Recent','Sailing','Tennis','Pinned'].map((text,i) => ({
    text, id:text, pinned:i===0 || i===4, source:i===0 ? 'default' as const : 'manual' as const,
    createdAt:'',updatedAt:''
  }));
  assert.deepEqual(rankCallNotes(notes,[{role:'user',content:'More about tennis'},{role:'model',content:'Sailing'}]),
    ['Pinned','Tennis','Recent','Sailing','Generic']);
  assert.deepEqual(rankCallNotes([],[]),[]);
});
