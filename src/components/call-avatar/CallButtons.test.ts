import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CallButtons } from './CallButtons';

test('the call bar and call settings offer separate voice and live video actions', () => {
  for (const expanded of [true, false]) {
    const render = (disabled: boolean) => renderToStaticMarkup(createElement(CallButtons, {
      expanded, disabled, dial: () => assert.fail('Rendering a button must not start a call'),
    }));
    const html = render(false);
    assert.equal(html.match(/<button /g)?.length, 2);
    assert.match(html, /aria-label="Voice call"/);
    assert.match(html, /aria-label="Video call"/);
    assert.match(html, /paid video minutes/);
    assert.doesNotMatch(html, /Show avatar|photo animation|choose avatar mode/i);
    assert.equal(render(true).match(/disabled=""/g)?.length, 2);
  }
});
