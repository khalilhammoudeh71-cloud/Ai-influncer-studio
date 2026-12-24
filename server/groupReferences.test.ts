import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupReferences} from './groupReferences';
const saved={name:'Persona',avatar:'https://example.com/person.jpg'};
const upload={name:'Guest',image:'data:image/jpeg;base64,YWJj'};
const third={name:'Third',image:'https://example.com/third.jpg'};
test('group photo retains all selected references in order',()=>{
  assert.deepEqual(groupReferences([upload,saved])?.images,[upload.image,saved.avatar]);
  const group=groupReferences([saved,upload,third]);
  assert.deepEqual(group?.images,[saved.avatar,upload.image,third.image]);
  assert.match(group!.prompt,/center: Guest.*right: Third/);
});
test('rejects missing photos and invalid counts',()=>{
  for(const people of [[saved],[saved,upload,third,saved],[saved,{name:'Missing'}],[saved,{name:'File',image:'data:text/plain;base64,YWJj'}]])
    assert.equal(groupReferences(people),null);
});
test('pair positions match the input order and explicit poses take precedence',()=>{
  const prompt=groupReferences([upload,saved])!.prompt;
  assert.match(prompt,/Reference 1 on the left: Guest\. Reference 2 on the right: Persona\./);
  assert.match(prompt,/Unless the concept requires a different pose/);
  assert.match(prompt,/Keep faces large, unobstructed and equally sharp/);
});
