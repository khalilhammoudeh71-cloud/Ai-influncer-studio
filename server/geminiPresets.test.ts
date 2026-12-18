import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPresets } from './geminiPresets';
test('lists only prebuilt Gemini voices across pages, including duplicates', async () => {
  const names = await loadPresets('test', async input => {
    const params = new URL(String(input)).searchParams;
    assert.equal(params.get('type'), 'prebuilt');
    return Response.json(params.has('page_token')
      ? { voices: [{ type: 'prebuilt', id: 'TestTwo' }, { type: 'replicated', id: 'Private' }] }
      : { voices: [{ type: 'prebuilt', id: 'TestOne' }, { type: 'prebuilt', id: 'TestOne' }], next_page_token: 'more' });
  });
  assert.deepEqual(names.filter(n => n.startsWith('Test')), ['TestOne', 'TestTwo']);
  assert.ok(!names.includes('Private'));
  await assert.rejects(loadPresets('test', async () => Response.json({ nextPageToken: 'loop' })));
});
