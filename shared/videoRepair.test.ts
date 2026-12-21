import test from 'node:test';
import assert from 'node:assert/strict';
import {findings,ranges} from './videoRepair';
const item={start:1,end:2,issue:'hand',fix:'restore fingers'};
test('combines overlapping repairs without losing directions',()=>{
 const jobs=ranges([item,{...item,start:1.8,end:3,fix:'restore eyes'},{...item,start:5,end:6}],6);
 assert.deepEqual(jobs.map(j=>[j.start,j.end]),[[.75,3.25],[4.75,6]]);
 assert.match(jobs[0].fix,/fingers.*eyes/);
});
test('bounds short repairs at either edge',()=>{
 assert.deepEqual(ranges([{...item,start:0,end:.01},{...item,start:3.99,end:4}],4).map(j=>[j.start,j.end]),[[0,.5],[3.5,4]]);
});
test('rejects invalid findings, accepts clean scans',()=>{
 assert.deepEqual(findings([],10),[]);
 for(const invalid of [{start:-1},{end:11},{fix:''},{start:2},{end:NaN}])assert.throws(()=>findings([{...item,...invalid}],10));
});
