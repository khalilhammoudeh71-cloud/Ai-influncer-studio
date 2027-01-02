"""Run at the repository root with Python Playwright and Chrome installed."""
import subprocess
from playwright.sync_api import sync_playwright, expect

# Simulate a provider that completes an old request even after cancellation.
source = """
import React from 'react';
import {createRoot} from 'react-dom/client';
import {useVoiceCatalog} from './src/hooks/useVoiceCatalog';

const calls = window.calls = [];
function fetchVoices(signal) {
  return new Promise((resolve, reject) => calls.push({signal, resolve, reject}));
}
function Catalog() {
  const {voices, loading, refresh, error} = useVoiceCatalog(fetchVoices, true);
  return <button onClick={refresh}>{loading ? 'pending' : error || voices.join(',')}</button>;
}
const root = createRoot(document.querySelector('main'));
window.dispose = () => root.unmount();
root.render(<Catalog/>);
"""
bundle = subprocess.run(
    ['node_modules/.bin/esbuild', '--bundle', '--loader=tsx', '--platform=browser'],
    input=source, text=True, capture_output=True, check=True,
).stdout

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page()
    page.set_content('<main></main>')
    page.add_script_tag(content=bundle)
    button = page.get_by_role('button')
    expect(button).to_have_text('pending')
    assert page.evaluate('calls.length') == 1
    button.click()
    assert page.evaluate('calls.length === 2 && calls[0].signal.aborted')
    page.evaluate("calls[1].resolve({voices:['updated']})")
    expect(button).to_have_text('updated')
    page.evaluate("calls[0].resolve({voices:['outdated']})")
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    expect(button).to_have_text('updated')
    button.click()
    page.evaluate("calls[2].reject(new Error('offline'))")
    expect(button).to_have_text('offline')
    button.click()
    page.evaluate("calls[3].resolve({voices:['recovered']})")
    expect(button).to_have_text('recovered')
    button.click()
    page.evaluate('dispose()')
    assert page.evaluate('calls[4].signal.aborted')
    browser.close()
    print('Voice catalog refresh, stale response, retry and unmount passed.')
