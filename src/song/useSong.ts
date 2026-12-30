import { useEffect, useRef, useState } from 'react';
import { mono } from '../utils/voiceMedia';
import type { SongInfo, SongSettings } from './songAnalysis';
import type { SongResponse } from './song.worker';

type Mix = {audio:AudioBuffer; settings:SongSettings};

// Keep at most one render in flight and one pending, even when dragging sliders.
// Worker state and its caches belong to one recording only.
export function useSong(original:AudioBuffer, settings:SongSettings) {
  const [info, setInfo] = useState<SongInfo>();
  const [mix, setMix] = useState<Mix>();
  const [error, setError] = useState('');
  const request = useRef<((next:SongSettings) => void) | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    let worker: Worker | undefined;
    let rendering: SongSettings | undefined;
    let pending: SongSettings | undefined;
    let revision = 0;
    const rate = original.duration > 180 ? 24000 : 44100;
    function fail(message:string) {
      if (!alive) return;
      setError(message);
      worker?.terminate();
      request.current = undefined;
    }
    function render(next:SongSettings) {
      if (rendering) { pending = next; return; }
      rendering = next;
      worker!.postMessage({settings:next, revision:++revision});
    }
    async function start() {
      try {
        const track = await mono(original,rate);
        if (!alive) return;
        worker = new Worker(new URL('./song.worker.ts', import.meta.url), {type:'module'});
        worker.onerror = () => fail('Mixing stopped. Try a shorter take or reopen Song Studio.');
        worker.onmessage = ({data}:MessageEvent<SongResponse>) => {
          if (!alive) return;
          if ('error' in data) return fail(data.error);
          if ('info' in data) {
            request.current = render;
            setInfo(data.info);
            return;
          }
          if (data.revision !== revision || !rendering) return;
          const current = rendering;
          rendering = undefined;
          if (pending && pending !== current) {
            const next = pending;
            pending = undefined;
            render(next);
            return;
          }
          pending = undefined;
          try {
            const audio = new AudioBuffer({numberOfChannels:2, length:data.channels[0].length, sampleRate:rate});
            data.channels.forEach((samples,i) => audio.getChannelData(i).set(samples));
            setMix({audio,settings:current});
          } catch {
            fail('Could not load the mix. Try a shorter recording.');
          }
        };
        const input = track.getChannelData(0).slice();
        worker.postMessage({input,rate},[input.buffer]);
      } catch {
        fail('Could not prepare this recording. Try a different file or reload the page.');
      }
    }
    void start();
    return () => { alive = false; request.current = undefined; worker?.terminate(); };
  },[original]);

  useEffect(() => {
    if (!info) return;
    const timer = window.setTimeout(() => request.current?.(settings),150);
    return () => window.clearTimeout(timer);
  },[info,settings]);
  return {info, mix, error};
}
