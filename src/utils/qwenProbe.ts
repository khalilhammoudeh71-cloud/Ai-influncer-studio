import {PCM_CAPTURE_WORKLET} from './pcmCaptureWorklet';
import {nearMicProcessor} from './nearMic';
export class QwenProbe {
  static clip='';
  chunks:ArrayBuffer[]=[];
  constructor(public mode:string){if(QwenProbe.clip)URL.revokeObjectURL(QwenProbe.clip);QwenProbe.clip='';}
  save(){
    const n=this.chunks.reduce((n,c)=>n+c.byteLength,0);
    const header=new DataView(new ArrayBuffer(44));
    const text=(offset:number,s:string)=>[...s].forEach((c,i)=>header.setUint8(offset+i,c.charCodeAt(0)));
    text(0,'RIFF');text(8,'WAVEfmt ');text(36,'data');
    const rate=this.ctx.sampleRate;
    for(const [i,v] of [[4,n+36],[16,16],[24,rate],[28,rate*2],[40,n]])header.setUint32(i,v,true);
    for(const [i,v] of [[20,1],[22,1],[32,2],[34,16]])header.setUint16(i,v,true);
    QwenProbe.clip=URL.createObjectURL(new Blob([header,...this.chunks],{type:'audio/wav'}));
  }
  marks:Record<string,number>={};
  endTime=0;
  mark(name:string){if(this.endTime && !(name in this.marks))this.marks[name]=Math.round(1000*(this.ctx.currentTime-this.endTime));}
  ctx = new AudioContext();
  src = this.ctx.createBufferSource();
  analyser = this.ctx.createAnalyser();
  startAt=0; first=0; last=0; peak=0; frames=0;
  timer?:ReturnType<typeof setInterval>;
  async input(signal:AbortSignal){
    signal.addEventListener('abort',()=>{ clearInterval(this.timer); void this.ctx.close(); },{once:true});
    await this.ctx.resume();
    const url=URL.createObjectURL(new Blob([nearMicProcessor,PCM_CAPTURE_WORKLET],{type:'application/javascript'}));
    try {await this.ctx.audioWorklet.addModule(url);} finally {URL.revokeObjectURL(url);}
    const data=await fetch(this.mode.includes('soft')?'/qa-soft.wav':'/qa-voice.wav',{signal});
    this.src.buffer=await this.ctx.decodeAudioData(await data.arrayBuffer());
    const dest=this.ctx.createMediaStreamDestination();
    this.src.connect(new AudioWorkletNode(this.ctx,'near-mic',{outputChannelCount:[1]})).connect(dest);
    return dest.stream;
  }
  receiver?: RTCRtpReceiver;
  listen(stream:MediaStream,receiver?:RTCRtpReceiver){
    this.receiver=receiver;
    this.ctx.createMediaStreamSource(stream).connect(this.analyser);
    const silent=this.ctx.createGain();silent.gain.value=0;
    const capture=new AudioWorkletNode(this.ctx,'native-pcm-capture');
    capture.port.onmessage=({data})=>this.chunks.push(data);
    this.analyser.connect(capture).connect(silent).connect(this.ctx.destination);
  }
  run(done:(result:string)=>void){
    this.startAt=this.ctx.currentTime+0.5;
    this.src.start(this.startAt);
    const input=this.src.buffer!.getChannelData(0);
    let i=input.length-1;while(i>0&&Math.abs(input[i])<0.008)i--;
    this.endTime=this.startAt+i/this.src.buffer!.sampleRate;
    const pitches:number[]=[];
    let jitter=0;
    const rate=this.ctx.sampleRate;
    const buf=new Float32Array(this.analyser.fftSize);
    let energy=0,packets=0;
    this.timer=setInterval(async ()=>{
      this.analyser.getFloatTimeDomainData(buf);
      let level=Math.sqrt(buf.reduce((n,x)=>n+x*x,0)/buf.length);
      if(level>0.01){
        let best=0.65,lag=0;
        for(let k=Math.floor(rate/390);k<rate/75;k+=2){
          let a=0,b=0,c=0;
          for(let j=0;j<1100;j+=4){a+=buf[j]*buf[j+k];b+=buf[j]**2;c+=buf[j+k]**2;}
          const r=a/Math.sqrt(b*c);if(r>best+0.025){best=r;lag=k;}
        }
        if(lag)pitches.push(Math.round(rate/lag));
      }
      const stats=await this.receiver?.getStats();
      stats?.forEach(s=>{
        if(s.type==='inbound-rtp'){
          packets=s.packetsReceived;jitter=Math.round(1000*s.jitterBufferDelay/s.jitterBufferEmittedCount)||0;
          level=Math.max(level,s.audioLevel||0,Math.sqrt(Math.max(0,s.totalAudioEnergy-energy)*50));
          energy=s.totalAudioEnergy||0;
        }
      });
      const now=this.ctx.currentTime;
      if(level>0.004){this.first ||=now;this.last=now;this.frames++;this.peak=Math.max(this.peak,level);}
      if((this.first && now-this.last>1.6)||now-this.startAt>23){
        clearInterval(this.timer);
        this.save();
        pitches.sort((a,b)=>a-b);
        done(JSON.stringify({mode:this.mode,...this.marks,jitter,packets,pitch:[.1,.5,.9].map(x=>pitches[Math.floor(x*pitches.length)]),ms:Math.round(1000*(this.last-this.first)),delay:this.first?Math.round(1000*(this.first-this.endTime)):null}));
      }
    },20);
  }
}
