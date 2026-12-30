import test from 'node:test';
import assert from 'node:assert/strict';
import { MediaBlob } from './mediaBlob';

test('output handles a late header, chunk boundaries and random-access MP4 patches',async () => {
  const file = new MediaBlob();
  const write = (position:number, ...data:number[])=>file.write({position,data:new Uint8Array(data)});
  write(3,3,4);
  write(5,5,6,7);
  write(0,0,1,2);
  write(4,40,50);
  write(7,70,80,90);
  write(10,100);
  const out = file.finish('video/mp4');
  assert.equal(out.type,'video/mp4');
  assert.deepEqual([...new Uint8Array(await out.arrayBuffer())],[0,1,2,3,40,50,6,70,80,90,100]);
});
