import test from 'node:test';
import assert from 'node:assert/strict';
import {authAvailability,socialError} from './socialAuth';

test('login providers reflect project settings and fail closed for invalid settings',()=>{
  for(const apple of [true,false])for(const google of [true,false]){
    assert.deepEqual(authAvailability({external:{apple,google,email:true}}),{google,apple});
  }
  assert.throws(()=>authAvailability({external:{google:'true'}}));
});
test('identity conflicts and disabled linking never advise switching accounts',()=>{
  assert.match(socialError('identity_already_exists'),/another Studio account/);
  assert.match(socialError('manual_linking_disabled'),/existing login/);
});
