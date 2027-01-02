import test from 'node:test';
import assert from 'node:assert/strict';
import {providerFailure,requirePredictionHost,readGeneratedImage} from './providerResponse';
import {isRetryableMediaJobFailure} from './mediaJobs';
test('provider rejection never returns a supposed result or private request data',async()=>{
  const error=await providerFailure(Response.json({message:'content flagged private',data:{url:'invalid'}},{status:500}));
  assert.match(error.message,/policy/);
  assert.doesNotMatch(error.message,/private|invalid/);
  assert.equal(isRetryableMediaJobFailure(error.status,error.message),false);
});
test('non-JSON errors retain status without echoing the body',async()=>{
  const error=await providerFailure(new Response('private',{status:429}));
  assert.equal(error.status,429);
  assert.doesNotMatch(error.message,/private/);
});
test('only the configured prediction origin can receive a polling token',()=>{
  requirePredictionHost('https://api.wavespeed.ai/api/v3/predictions/sample');
  assert.throws(()=>requirePredictionHost('https://example.org/'));
});
test('a parsed edit failure preserves its billing classification',async()=>{
  const failure=await providerFailure(Response.json({error:{message:'billing private'}},{status:400}));
  assert.match(failure.message,/credits/);
  assert.doesNotMatch(failure.message,/private/);
  assert.equal(isRetryableMediaJobFailure(failure.status,failure.message),false);
});

test('image responses accept provider media and reject chat or error payloads', async () => {
  const success = Response.json({data:[{url:'https://example.org/generated.png'}]});
  assert.equal(await readGeneratedImage(success), 'https://example.org/generated.png');
  assert.equal(await readGeneratedImage(Response.json({data:[{b64_json:'AQID'}]})), 'data:image/jpeg;base64,AQID');
  await assert.rejects(readGeneratedImage(Response.json({choices:[{message:{content:'text'}}]})), /no usable image/);
  await assert.rejects(readGeneratedImage(Response.json({data:[{url:'https://example.org/'}]},{status:402})), /credits/);
  await assert.rejects(readGeneratedImage(new Response('bad gateway',{status:502})), /HTTP 502/);
});
