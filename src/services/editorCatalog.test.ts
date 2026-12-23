import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readEditorCatalog} from './editorCatalog';

test('a slow catalog can recover with a fresh request',async()=>{
  let reads=0;
  const editors=await readEditorCatalog(async()=>{
    if(++reads===1) throw new DOMException('signal timed out','TimeoutError');
    return ['editor'];
  });
  assert.deepEqual(editors,['editor']);
  assert.equal(reads,2);
});

test('stop after two timeouts and do not repeat canceled or unauthorized reads',async()=>{
  for(const name of ['TimeoutError','AbortError','Unauthorized']){
    let reads=0;
    const failure=new DOMException('failed',name);
    await assert.rejects(readEditorCatalog(async()=>{reads++;throw failure}),failure);
    assert.equal(reads,name==='TimeoutError'?2:1);
  }
});
