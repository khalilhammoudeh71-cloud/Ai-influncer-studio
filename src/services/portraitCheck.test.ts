import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessImage,canCorrect,portraitPlan,personaPlan} from './portraitCheck';

test('scene, product and swap inputs select the correct identity',()=>{
  const edit={sourceImage:'person',additionalImage:'other'};
  for(const referenceRole of ['shoot','location','scene','product-presenter'])
    assert.equal(portraitPlan({...edit,referenceRole}).reference,'person');
  assert.equal(portraitPlan({...edit,referenceRole:'face-only'}).reference,'other');
  for(const referenceRole of ['product-only','group'])
    assert.equal(portraitPlan({...edit,referenceRole}).reference,undefined);
});

test('explicit identity choices and participant count take precedence',()=>{
  const p={persona:{avatar:'fallback',referenceImage:'persona'},referenceImage:'selected',prompt:'portrait'};
  assert.equal(personaPlan(p,{}).reference,'selected');
  assert.equal(personaPlan(p,{participants:['a','b']}).reference,undefined);
  assert.equal(personaPlan(p,{quality:{expectedParticipantCount:0}}).reference,undefined);
  for(const flags of [{identityLock:false},{isCreatorSolo:true},{isDuoShoot:true}])
    assert.equal(portraitPlan({...flags,referenceImage:'source'}).reference,undefined);
});

test('protected edits score only, even if a candidate is returned',async()=>{
  for(const flags of [{maskImage:'mask'},...['repair','extend','face'].map(kind=>({photoFrame:{kind}})),
    {additionalInstructions:'EXPRESSION REQUEST: surprise'},{prompt:'CAMERA ANGLE: eye level'},{prompt:'Show a side profile'}]){
    const plan=portraitPlan({sourceImage:'ref',...flags});
    assert.equal(canCorrect(plan),false);
    const result=await assessImage('original',plan,async()=>({url:'candidate',corrected:true,score:.95}));
    assert.equal(result.url,'original');
  }
});

test('skip unreferenced images and partial crops',async()=>{
  for(const plan of [{},{reference:'original'},{reference:'ref',mode:'defer' as const}]){
    assert.equal((await assessImage('original',plan)).status,'skipped');
  }
});

test('weak or unavailable results keep the original, verified corrections replace it',async()=>{
  const plan={reference:'ref'};
  for(const score of [.80,NaN])assert.equal((await assessImage('original',plan,async()=>({score,url:'edited',corrected:true}))).url,'original');
  assert.equal((await assessImage('original',plan,async()=>{throw Error('No face')})).status,'unavailable');
  const result=await assessImage('original',plan,async()=>({score:.94,url:'edited',corrected:true}));
  assert.equal(result.url,'edited');
  assert.equal(result.status,'corrected');
});

test('batch checks run one at a time and retain each source',async()=>{
  let active=0,peak=0;
  const results=await Promise.all(['a','b','c'].map(reference=>assessImage('result',{reference},async(_,ref)=>{
    peak=Math.max(peak,++active);
    await Promise.resolve();
    active--;
    return {url:ref+'!',score:.95,corrected:true};
  })));
  assert.equal(peak,1);
  assert.deepEqual(results.map(r=>r.url),['a!','b!','c!']);
});
