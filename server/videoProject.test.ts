import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {planSections} from '../shared/continuity';
import {ContinueVideo,FILM,validateProject,videoProject,type State} from './videoProject';
import {match} from './videoAssembly';
const owner='test-owner';
const request={modelId:'wavespeed-v2v:alibaba/wan-3.0/video-edit',requestMode:'studio',prompt:'Apply warm lighting',
  project:{length:30,source:owner+'/video/'+'a'.repeat(64)+'.mp4',sections:[{start:0,end:30}],enhanced:true}};
test('rejects invalid ownership and out-of-bounds selections',()=>{
  assert.throws(()=>validateProject(request,'other'));
  assert.throws(()=>validateProject({...request,project:{...request.project,length:29}},owner));
  assert.throws(()=>validateProject({...request,project:{...request.project,sections:[{start:1,end:5},{start:4,end:8}]}},owner));
});
test('smart cuts use a nearby scene within the price and length limits',()=>{
  const motion=Array(300).fill(.1);motion[123]=.55;
  const parts=planSections('wan-3.0',[{start:0,end:24.5}],false,motion);
  assert.equal(parts[0].end,12.3);
  assert.equal(parts[0].scene,true);
  assert.equal(parts[1].start,parts[0].end);
});
test('all durations retain coverage and overlap only when opted in',()=>{
  for(const id of ['wan-3.0','kling','aleph-2','unknown'])for(let i=5;i<=300;i++){
    for(const enabled of [true,false]){
      const end=i/10,sections=[{start:0,end}];
      const plan=planSections(id,sections,enabled,Array.from({length:301},(_,i)=>Math.abs(Math.sin(i))*.32));
      assert.ok(Math.abs(plan.at(-1)!.end-end)<.0001);
      const quoted=planSections(id,sections,enabled);
      plan.forEach((p,i)=>{
        assert.ok(p.end-p.start<=quoted[i].duration+.001);
        if(i)assert.ok(Math.abs(p.start-plan[i-1].end+(enabled?.4:0))<.0001);
      });
    }
  }
});
test('detect large jumps and cap color correction',()=>{
  assert.equal(match(Buffer.alloc(192,200),Buffer.alloc(192,42)).jump,true);
  assert.equal(match(Buffer.alloc(192,65),Buffer.alloc(192,45)).offset[0],.045);
});
test('fresh workers resume pending and saved parts after interruption',{skip:!process.env.STUDIO_EDIT_FIXTURE},async()=>{
  const data=new Map<string,Buffer>([[request.project.source,await readFile(process.env.STUDIO_EDIT_FIXTURE!)]]);
  const storage:any={
    download:async(k:string)=>({data:new Blob([new Uint8Array(data.get(k)!)])}),
    upload:async(k:string,b:Buffer)=>{data.set(k,b);return {}},
    createSignedUrl:async(k:string)=>({data:{signedUrl:k}})
  };
  let state:State={done:0},submissions=0,interrupted=false,anchors=0;
  const run=()=>videoProject(request,'film-test',owner,structuredClone(state),async(_s,_n,current)=>{state=structuredClone(current)},async r=>{
    const hook=r[FILM];
    if(!hook.state.pending){
      submissions++;
      if(hook.guide)anchors++;
      hook.state.pending={submission:{id:submissions},reservation:null};
      await hook.save();
      if(!interrupted){interrupted=true;throw new ContinueVideo()}
    }
    return {status:200,payload:{videoUrl:r.sourceVideo}};
  },()=>true,storage,async url=>new Response(new Uint8Array(data.get(String(url))!)));
  for(let i=0;i<4;i++)await assert.rejects(run,ContinueVideo);
  const out=await run();
  assert.equal(submissions,3);assert.equal(anchors,2);
  assert.ok(data.get(out.payload.videoUrl)!.length>1000);
});

import {editSpeed} from './videoAssembly';
test('ignore Seedance padding without changing other retimed edits',()=>{
  assert.equal(editSpeed('seedance-2.5-flash',1,3.7),1);
  assert.equal(editSpeed('wan-3',1,4),.25);
  assert.equal(editSpeed('seedance-2.5-flash',6,5),1.2);
});

test('only an explicit preparation flag activates corrected-source blending',()=>{
  const project=(value:unknown)=>validateProject({...request,project:{...request.project,obstructionPrepared:value}},owner);
  assert.equal(project(true).obstructionPrepared,true);
  assert.equal(project(false).obstructionPrepared,undefined);
  assert.equal(project('false').obstructionPrepared,undefined);
});
