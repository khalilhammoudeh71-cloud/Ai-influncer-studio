import { GEMINI_LIVE_VOICES } from '../shared/nativeVoice';

export async function loadPresets(key: string, request = fetch) {
  const names = new Set<string>();
  const seen = new Set<string>();
  const signal = AbortSignal.timeout(18000);
  let page = '';
  do {
    if (seen.has(page) || seen.size >= 50) throw Error('Incomplete voice catalog');
    seen.add(page);
    const url = new URL('https://generativelanguage.googleapis.com/v1beta/voices');
    url.searchParams.set('type', 'prebuilt');
    url.searchParams.set('page_size', '1000');
    if (page) url.searchParams.set('page_token', page);
    const response = await request(url, { headers: { 'x-goog-api-key': key }, signal, redirect: 'error' });
    if (!response.ok) throw Error('Catalog unavailable');
    const data = await response.json();
    for (const voice of data.voices || []) {
      if (voice.type === 'prebuilt' && typeof voice.id === 'string' && voice.id.trim()) names.add(voice.id);
    }
    page = data.next_page_token || data.nextPageToken || '';
  } while (page);
  if (!names.size) throw Error('No presets returned');
  return [...new Set<string>([...GEMINI_LIVE_VOICES, ...names])].sort();
}

let cache: { expires: number; list: Promise<string[]> } | undefined;
export function geminiPresets() {
  const key = process.env.GEMINI_API_KEY || process.env.Gemini_api_key || process.env.gemini_api_key;
  if (!key) throw Error('Gemini unavailable');
  if (!cache || cache.expires < Date.now()) {
    cache = { expires: Date.now() + 3600000, list: loadPresets(key).catch(error => { cache = undefined; throw error; }) };
  }
  return cache.list;
}
