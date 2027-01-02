import test from 'node:test';
import assert from 'node:assert/strict';
import { startDialectRecording } from './dialectRecording';

for (const scenario of ['late permission', 'constructor failure', 'start failure', 'recorder error', 'empty', 'cancel', 'success']) {
  test('dialect microphone releases tracks on ' + scenario, async t => {
    const controller = new AbortController();
    const samples: File[] = [];
    let failures = 0, stopped = 0;
    class Recorder {
      static isTypeSupported(type: string) { return type === 'audio/mp4'; }
      state = 'inactive';
      mimeType = 'audio/mp4';
      onerror?: () => void;
      onstop?: () => void;
      ondataavailable?: (e: {data: Blob}) => void;
      constructor() {
        if (scenario === 'constructor failure') throw new Error('unsupported');
      }
      start() {
        if (scenario === 'start failure') throw new Error('unavailable');
        this.state = 'recording';
        if (scenario === 'recorder error') setTimeout(() => this.onerror?.(), 0);
      }
      stop() {
        this.state = 'inactive';
        if (scenario !== 'empty') this.ondataavailable?.({data: new Blob(['test'])});
        this.onstop?.();
      }
    }
    const fake = (key:string, value:unknown) => {
      const before = Object.getOwnPropertyDescriptor(globalThis,key);
      Object.defineProperty(globalThis,key,{configurable:true,value});
      t.after(() => {
        if (before) Object.defineProperty(globalThis,key,before);
        else Reflect.deleteProperty(globalThis,key);
      });
    };
    fake('MediaRecorder',Recorder);
    fake('navigator',{mediaDevices:{getUserMedia:async () => {
      if (scenario === 'late permission') controller.abort();
      return {getTracks:()=>[{stop:()=>stopped++}]};
    }}});
    const start = startDialectRecording({signal:controller.signal,word:true,
      onSample: file => samples.push(file), onFailure: () => failures++});
    if (scenario.endsWith('failure') || scenario === 'late permission') await assert.rejects(start);
    else {
      const stop = await start;
      if (scenario === 'cancel') controller.abort();
      else if (scenario === 'recorder error') await new Promise(resolve => setTimeout(resolve,10));
      else stop();
    }
    controller.abort();
    assert.equal(stopped,1);
    assert.equal(failures,scenario === 'recorder error' || scenario === 'empty' ? 1 : 0);
    assert.equal(samples.length,scenario === 'success' ? 1 : 0);
    if (samples.length) assert.equal(samples[0].name,'Word pronunciation.m4a');
  });
}
