import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanupRanges,requestsCleanup} from '../../shared/videoCleanup';

test('explicit removal requests trigger preparation regardless of punctuation',()=>{
  for(const prompt of [
    'Remove the large blurry foreground obstruction near the two second mark. Keep the exact face.',
    'Keep the face and clear the brief blur',
    'Remove the blurry brown foreground overlay flashing into the bottom right frame.',
    'Fix the blur at 2s'
  ])assert.ok(requestsCleanup(prompt),prompt);
});
test('preserve intentional effects and skip unrelated edits',()=>{
  for(const prompt of ['Do not remove the obstruction','Keep the foreground blur','Remove background blur',
    'Add soft foreground blur','Remove the watermark and add a foreground blur','Stylize video'])
    assert.equal(requestsCleanup(prompt),false,prompt);
});
test('only prepare requested repair intervals with enough video context',()=>{
  const a={start:1,end:2,fix:'Remove the obstruction'};
  const b={start:3,end:4,fix:'Adjust speech timing'};
  assert.deepEqual(cleanupRanges('',[a,b],5),[a]);
  assert.deepEqual(cleanupRanges('Remove the obstruction',undefined,.8),[]);
  assert.deepEqual(cleanupRanges('Remove the obstruction',undefined,4),[{start:0,end:4}]);
});
