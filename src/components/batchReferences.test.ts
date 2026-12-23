import {test} from 'node:test';
import assert from 'node:assert/strict';
import {batchReferences} from './batchReferences';

const persona={avatar:'avatar',referenceImage:'anchor',identityReferences:[
  {image:'anchor',view:'front',approved:true},
  {image:'ignore',view:'expression',approved:false},
  {image:'smile',view:'expression',approved:true},
  {image:'angle',view:'three-quarter',approved:true}
] as const};
test('use the approved primary, expression and angle',()=>{
  assert.deepEqual(batchReferences({...persona,identityReferences:[...persona.identityReferences]},[]),['anchor','smile','angle']);
});
test('never mix a custom donor with persona references',()=>{
  assert.deepEqual(batchReferences({avatar:'avatar'},['a','b','a','c']),['a','b','c']);
});
test('empty approval set cannot fall back to avatar',()=>{
  assert.deepEqual(batchReferences({avatar:'avatar',identityReferences:[]},[]),[]);
});
