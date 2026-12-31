import test from 'node:test';
import assert from 'node:assert/strict';
import { requireIdentityPass, VisualReviewError } from './personaIdentityPolicy';
import { isRetryableMediaJobFailure } from './mediaJobs';
import { buildMediaQualityRetryPrompt, parseMediaQualityReport, parseVisualReview, unavailableVisualReview } from './media-quality';

const identityMatch = {
  observedParticipantCount: 1,
  countConfidence: 0.98,
  identities: [{ name: 'Leen Hasan', present: true, verdict: 'match', confidence: 0.95 }],
};
test('identity and scene uncertainty are reported independently without approving the overall result',()=>{
 const result=parseMediaQualityReport(JSON.stringify({...identityMatch,promptFidelity:[{criterion:'framing',applicable:true,satisfied:false,confidence:0.68}]}),['Leen Hasan']);
 assert.equal(result.identityStatus,'passed');assert.equal(result.sceneStatus,'unavailable');assert.equal(result.status,'unavailable');
 assert.match(result.reasons.join(' '),/framing/i);assert.doesNotMatch(result.reasons.join(' '),/preserved/i);
});
test('identity-only review does not depend on a scene checklist',()=>{
 const result=parseMediaQualityReport(JSON.stringify(identityMatch),['Leen Hasan'],1,{strictFidelity:false});
 assert.equal(result.identityStatus,'passed');assert.equal(result.sceneStatus,'not-requested');assert.equal(result.status,'passed');
});
test('video drift overrides a global match and missing segment evidence remains inconclusive',()=>{
 const temporalChecks=['beginning','middle','end'].map(segment=>({name:'Leen Hasan',segment,verdict:'match',confidence:0.95,faceVisible:true}));
 const inspect=(checks:any[])=>parseMediaQualityReport(JSON.stringify({...identityMatch,temporalChecks:checks}),['Leen Hasan'],1,{video:true,strictFidelity:false});
 assert.equal(inspect(temporalChecks).status,'passed');
 assert.equal(inspect(temporalChecks.slice(0,2)).status,'unavailable');
 assert.equal(inspect(temporalChecks.map(x=>x.segment==='middle'?{...x,verdict:'mismatch'}:x)).status,'failed');
 assert.equal(inspect(temporalChecks.map(x=>x.segment==='middle'?{...x,faceVisible:false}:x)).status,'unavailable');
 assert.equal(inspect([...temporalChecks,temporalChecks[0]]).status,'unavailable');
 assert.equal(inspect([...temporalChecks,{...temporalChecks[0],name:'Unexpected person'}]).status,'unavailable');
});
test('malformed confidence cannot become a high-confidence identity and Unicode names stay distinct',()=>{
 const bad={...identityMatch,countConfidence:true,identities:[{...identityMatch.identities[0],confidence:true}]};
 assert.equal(parseMediaQualityReport(JSON.stringify(bad),['Leen Hasan'],1,{strictFidelity:false}).status,'unavailable');
 assert.equal(parseMediaQualityReport(JSON.stringify({...identityMatch,countConfidence:12}),['Leen Hasan'],1,{strictFidelity:false}).status,'unavailable');
 const ar={observedParticipantCount:2,countConfidence:0.99,identities:[{name:'ليان',present:true,verdict:'match',confidence:0.99}]};
 assert.equal(parseMediaQualityReport(JSON.stringify(ar),['ليان','سارة'],1,{strictFidelity:false}).status,'unavailable');
});

test('fails a render when a confidently requested pose is missing', () => {
  const report = parseMediaQualityReport(JSON.stringify({
    ...identityMatch,
    promptFidelity: [
      { criterion: 'pose', applicable: true, satisfied: false, confidence: 0.94 },
      { criterion: 'lighting', applicable: true, satisfied: true, confidence: 0.90 },
      { criterion: 'text', applicable: true, satisfied: true, confidence: 0.99 },
    ],
  }), ['Leen Hasan']);

  assert.equal(report.status, 'failed');
  assert.match(report.reasons.join(' '), /requested pose/i);
});

test('passes identity and every applicable prompt-fidelity check', () => {
  const report = parseMediaQualityReport(JSON.stringify({
    ...identityMatch,
    promptFidelity: [
      { criterion: 'pose', applicable: true, satisfied: true, confidence: 0.91 },
      { criterion: 'setting', applicable: true, satisfied: true, confidence: 0.88 },
      { criterion: 'gaze', applicable: false, satisfied: null, confidence: 0.95 },
      { criterion: 'wardrobe', applicable: true, satisfied: true, confidence: 0.93 },
      { criterion: 'lighting', applicable: true, satisfied: true, confidence: 0.89 },
      { criterion: 'framing', applicable: true, satisfied: true, confidence: 0.86 },
      { criterion: 'text', applicable: true, satisfied: true, confidence: 0.99 },
    ],
  }), ['Leen Hasan']);

  assert.equal(report.status, 'passed');
});

test('adds prompt-checklist correction language to the single retry', () => {
  const report = parseMediaQualityReport(JSON.stringify({
    ...identityMatch,
    promptFidelity: [{ criterion: 'framing', applicable: true, satisfied: false, confidence: 0.9 }],
  }), ['Leen Hasan']);
  const retry = buildMediaQualityRetryPrompt('Seated on the edge of a bed, full torso visible.', ['Leen Hasan'], report);
  assert.match(retry, /visual checklist/i);
  assert.match(retry, /requested framing was not followed/i);
  assert.match(retry, /Seated on the edge of a bed/i);
});
test('a wrong expression fails independently of a matching identity even without scene checks',()=>{
 const options={strictFidelity:false,expressionRequested:true};
 const result=parseMediaQualityReport(JSON.stringify({...identityMatch,expressionCheck:{satisfied:false,confidence:0.97}}),['Leen Hasan'],1,options);
 assert.equal(result.identityStatus,'passed');assert.equal(result.expressionStatus,'failed');assert.equal(result.status,'failed');
 assert.match(result.reasons.join(' '),/expression/i);
});
test('missing, duplicate or weak expression evidence cannot be reported as verified',()=>{
 for(const expressionCheck of [undefined,{satisfied:true,confidence:0.4},{satisfied:true,confidence:true},[{satisfied:true,confidence:0.99}]]){
  const result=parseMediaQualityReport(JSON.stringify({...identityMatch,expressionCheck}),['Leen Hasan'],1,{strictFidelity:false,expressionRequested:true});
  assert.equal(result.identityStatus,'passed');assert.equal(result.expressionStatus,'unavailable');assert.equal(result.status,'unavailable');
 }
 const result=parseMediaQualityReport(JSON.stringify({...identityMatch,expressionCheck:{satisfied:true,confidence:0.91}}),['Leen Hasan'],1,{strictFidelity:false,expressionRequested:true});
 assert.equal(result.expressionStatus,'passed');assert.equal(result.status,'passed');
});

test('blocked or interrupted reviews cannot approve even a plausible partial answer', () => {
  for (const [metadata, issue] of [
    [{ promptFeedback: { blockReason: 'SAFETY' } }, 'blocked'],
    [{ candidates: [{ finishReason: 'PROHIBITED_CONTENT' }] }, 'blocked'],
    [{ candidates: [{ finishReason: 'IMAGE_SAFETY' }] }, 'blocked'],
    [{ candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'incomplete'],
    [{ candidates: [{ finishReason: 'OTHER' }] }, 'interrupted'],
  ] as const) {
    const result = parseVisualReview({
      promptFeedback: 'promptFeedback' in metadata ? metadata.promptFeedback : undefined,
      candidates: 'candidates' in metadata ? [...metadata.candidates] : undefined,
      text: JSON.stringify(identityMatch),
    }, ['Leen Hasan'], 2, { strictFidelity: false });
    assert.equal(result.reviewIssue, issue);
    assert.equal(result.attempt, 2);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.identities[0]?.verdict, 'uncertain');
    assert.throws(() => requireIdentityPass(result), VisualReviewError);
  }
});

test('no verdict is distinct from a mismatch and never suggests switching the image model', () => {
  const names = ['Sample'];
  const sensitive = 'private text from the reviewer';
  const cases = [
    parseVisualReview({ promptFeedback: { blockReason: 'OTHER' }, get text(): string { throw Error('do not read'); } }, names),
    parseVisualReview({ candidates: [] }, names),
    parseVisualReview({ text: '  ' }, names),
    parseVisualReview({ candidates: [{ finishReason: 'STOP' }], text: sensitive }, names),
    unavailableVisualReview(names, 'timeout', 1),
    unavailableVisualReview(names, 'unavailable', 1),
  ];
  assert.deepEqual(cases.map(r => r.reviewIssue), ['blocked', 'empty', 'empty', 'malformed', 'timeout', 'unavailable']);
  for (const report of cases) {
    assert.equal(report.identityStatus, 'unavailable');
    assert.throws(() => requireIdentityPass(report), error => {
      assert.ok(error instanceof VisualReviewError);
      assert.doesNotMatch(error.message, /private text|wrong face|does not match|different model/i);
      assert.equal(isRetryableMediaJobFailure(error.status, error.message), false);
      return true;
    });
  }
});

test('a finished visual review still uses the existing identity and scene requirements', () => {
  const response = { candidates: [{ finishReason: 'STOP' }], text: JSON.stringify(identityMatch) };
  const names = ['Leen Hasan'];
  assert.equal(parseVisualReview(response, names).status, 'unavailable');
  const report = parseVisualReview(response, names, 1, {strictFidelity:false});
  assert.equal(report.status, 'passed');
  assert.equal(report.reviewIssue, undefined);
  const mismatch = parseVisualReview({ ...response, text: response.text.replace('"match"', '"mismatch"') }, names);
  assert.equal(mismatch.status, 'failed');
  assert.equal(mismatch.reviewIssue, undefined);
  assert.throws(() => requireIdentityPass(mismatch), /does not sufficiently match/);
});
