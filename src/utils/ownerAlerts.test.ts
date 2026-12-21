import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerAlerts} from './ownerAlerts';
test('generation alerts are absent without owner data and fire independently',()=>{
  assert.deepEqual(ownerAlerts(),[]);
  const h={spend24h:'9.99',failures24h:2,alertUsd:10};
  assert.deepEqual(ownerAlerts(h),[]);
  assert.equal(ownerAlerts({...h,spend24h:'10.00'}).length,1);
  assert.equal(ownerAlerts({...h,failures24h:3}).length,1);
  assert.equal(ownerAlerts({...h,spend24h:11,failures24h:4}).length,2);
});
