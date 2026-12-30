import { songSession } from './songMix';
import type { SongSettings, SongInfo } from './songAnalysis';
import type { Stereo } from './instruments';

export type SongRequest = {input:Float32Array; rate:number} | {settings:SongSettings; revision:number};
export type SongResponse = {info:SongInfo} | {channels:Stereo; revision:number} | {error:string};

let session:ReturnType<typeof songSession> | undefined;
self.onmessage = ({data}:MessageEvent<SongRequest>) => {
  try {
    if ('input' in data) {
      session = songSession(data.input,data.rate);
      self.postMessage({info:session.info});
    } else if (session) {
      const channels = session.render(data.settings);
      self.postMessage({channels, revision:data.revision}, {transfer:channels.map(c=>c.buffer)});
    }
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : 'The song could not be mixed.'});
  }
};
