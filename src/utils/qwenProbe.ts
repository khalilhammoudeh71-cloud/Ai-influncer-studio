import {nearMicProcessor} from './nearMic';
export class QwenProbe {
  ctx = new AudioContext();
  src = this.ctx.createBufferSource();
  analyser = this.ctx.createAnalyser();
  startAt=0; first=0; last=0; peak=0; frames=0;
  timer?:ReturnType<typeof setInterval>;
  async input(signal:AbortSignal){
    signal.addEventListener('abort',()=>{ clearInterval(this.timer); void this.ctx.close(); },{once:true});
    await this.ctx.resume();
    const url=URL.createObjectURL(new Blob([nearMicProcessor],{type:'application/javascript'}));
    try {await this.ctx.audioWorklet.addModule(url);} finally {URL.revokeObjectURL(url);}
    const data=await fetch('/qa-voice.wav',{signal});
    this.src.buffer=await this.ctx.decodeAudioData(await data.arrayBuffer());
    const dest=this.ctx.createMediaStreamDestination();
    this.src.connect(new AudioWorkletNode(this.ctx,'near-mic',{outputChannelCount:[1]})).connect(dest);
    return dest.stream;
  }
  receiver?: RTCRtpReceiver;
  listen(stream:MediaStream,receiver:RTCRtpReceiver){
    this.receiver=receiver;
    this.ctx.createMediaStreamSource(stream).connect(this.analyser);
    const silent=this.ctx.createGain();silent.gain.value=0;
    this.analyser.connect(silent).connect(this.ctx.destination);
  }
  run(done:(result:string)=>void){
    this.startAt=this.ctx.currentTime+0.5;
    this.src.start(this.startAt);
    const buf=new Float32Array(this.analyser.fftSize);
    let energy=0,packets=0;
    this.timer=setInterval(async ()=>{
      this.analyser.getFloatTimeDomainData(buf);
      let level=Math.sqrt(buf.reduce((n,x)=>n+x*x,0)/buf.length);
      const stats=await this.receiver?.getStats();
      stats?.forEach(s=>{
        if(s.type==='inbound-rtp'){
          packets=s.packetsReceived;
          level=Math.max(level,s.audioLevel||0,Math.sqrt(Math.max(0,s.totalAudioEnergy-energy)*50));
          energy=s.totalAudioEnergy||0;
        }
      });
      const now=this.ctx.currentTime;
      if(level>0.004){this.first ||=now;this.last=now;this.frames++;this.peak=Math.max(this.peak,level);}
      if((this.first && now-this.last>1.6)||now-this.startAt>23){
        clearInterval(this.timer);
        done(JSON.stringify({packets,energy,frames:this.frames,peak:this.peak,seconds:this.last-this.first,delay:this.first?this.first-this.startAt-this.src.buffer!.duration:null}));
      }
    },20);
  }
}
