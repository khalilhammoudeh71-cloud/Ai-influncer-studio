import {test} from 'node:test';
import assert from 'node:assert/strict';
import {keyedRows} from './keyedRows';

test('reordering distinct results preserves identities, including repeated captions', () => {
  const keys = (values:string[]) => keyedRows(values, value => value).map(x => x.rowKey);
  const [a,b,again] = keys(['alpha','beta','alpha']);
  assert.notEqual(a,again);
  assert.deepEqual(keys(['beta','alpha','alpha']),[b,a,again]);
  assert.deepEqual(keyedRows(null,String),[]);
});
