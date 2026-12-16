export const PCM_CAPTURE_WORKLET=`class Capture extends AudioWorkletProcessor {
 constructor(){super();this.frames=[];this.count=0;this.muted=false;this.port.onmessage=e=>this.muted=!!e.data.muted;}
 process(inputs){const channel=inputs[0]?.[0];if(!channel)return true;
  const copy=new Float32Array(channel.length);if(!this.muted)copy.set(channel);this.frames.push(copy);this.count+=copy.length;
  if(this.count>=sampleRate/10){const bytes=new ArrayBuffer(this.count*2),view=new DataView(bytes);let i=0;for(const frame of this.frames)for(const x of frame)view.setInt16((i++)*2,Math.round(Math.max(-1,Math.min(1,x))*(x<0?32768:32767)),true);this.port.postMessage(bytes,[bytes]);this.frames=[];this.count=0;}return true;
 }} registerProcessor('native-pcm-capture',Capture);`;
