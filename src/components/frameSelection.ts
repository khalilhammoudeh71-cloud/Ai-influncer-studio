import type {FacePose,MotionTake} from '../../shared/videoReference';
import type {IdentityView} from '../../shared/personaIdentitySet';

export type Candidate = FacePose & {
  time:number; quality:number; vector:Float32Array; signature:Uint8Array;
};
export const clamp=(n:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export function shotView(f:FacePose):IdentityView {
  if(Math.abs(f.yaw)>=49) return 'profile';
  if(Math.abs(f.yaw)>=17) return 'three-quarter';
  return f.smile>.38 || f.brow>.55 || f.jaw>.38 ? 'expression':'front';
}
export function shotLabel(f:FacePose) {
  const side=f.yaw<0?'left':'right';
  switch(shotView(f)) {
    case 'profile':return 'Profile · '+side;
    case 'three-quarter':return '¾ '+side;
    case 'expression':return f.smile>.38?'Smile':f.brow>.55?'Raised brows':'Speaking';
    default:return Math.abs(f.pitch)>=16?'Angled front':'Front';
  }
}
export function frameSize(w:number,h:number,longSide=2048) {
  const scale=longSide/Math.max(w,h);
  return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}

// Distribute short runs across a long clip. Motion estimates never bridge unobserved gaps.
export function sampleTimes(seconds:number,requested:number) {
  const windows=Math.max(1,Math.min(Math.ceil(seconds/7),Math.max(6,Math.ceil(requested/2))));
  const length=Math.min(7,seconds/windows);
  const samples=Math.min(42,Math.max(2,Math.ceil(length*(windows===1?6:3))));
  return Array.from({length:windows*samples},(_,i)=>{
    const start=windows===1?0:Math.floor(i/samples)*(seconds-length)/(windows-1);
    return start+length*(i%samples+.25)/samples;
  });
}

const similarity=(a:Candidate,b:Candidate)=>a.vector.reduce((s,v,i)=>s+v*b.vector[i],0);
function difference(a:Candidate,b:Candidate){
  const visual=a.signature.reduce((s,v,i)=>s+Math.abs(v-b.signature[i]),0)/a.signature.length;
  const pose=Math.hypot((a.yaw-b.yaw)/27,(a.pitch-b.pitch)/24,(a.roll-b.roll)/23,
    (a.smile-b.smile)*1.6,(a.brow-b.brow)*1.25,(a.jaw-b.jaw)*1.25);
  return {novelty:Math.min(1.8,pose)+Math.min(1,visual/45)*.36,duplicate:pose<.26 && visual<10};
}

export function chooseFrames(frames:Candidate[],count:number) {
  if(!frames.length) throw Error('No clear solo face found. Try a brighter, closer video with one person in view.');
  // Choose a sharp anchor in the largest group. Never merge by chaining weak matches.
  const ranked=frames.filter(f=>f.quality>=.28).map(frame=>{
    const support=frames.filter(f=>similarity(f,frame)>=.4).length;
    const score=frame.quality+1.6*support/frames.length-.42*Math.min(1,Math.abs(frame.yaw)/45)
      -.17*Math.min(1,Math.abs(frame.pitch)/35)-.15*frame.jaw-.13*frame.smile-.08*frame.brow;
    return {frame,score};
  }).sort((a,b)=>b.score-a.score);
  const best=ranked[0];
  if(!best)throw Error('No sharp, open-eyed frames found. Try steadier footage in good light.');
  const anchor=best.frame;
  const same=frames.filter(f=>similarity(f,anchor)>=.4);
  const selected=[anchor];
  let pool=same.filter(f=>f!==anchor && f.quality>=Math.max(.28,anchor.quality*.52));
  while(selected.length<count && pool.length){
    const choices=pool.map(frame=>{
      const distances=selected.map(s=>difference(s,frame));
      if(distances.some(d=>d.duplicate)) return;
      const gap=Math.min(...selected.map(s=>Math.abs(s.time-frame.time)));
      const score=frame.quality+.46*Math.min(...distances.map(d=>d.novelty))+.09*Math.min(1,gap/1.5)
        +.16*Number(!selected.some(s=>shotView(s)===shotView(frame)));
      return {frame,score};
    }).filter((c):c is {frame:Candidate;score:number}=>!!c).sort((a,b)=>b.score-a.score);
    if(!choices.length) break;
    selected.push(choices[0].frame);
    pool=choices.slice(1).map(c=>c.frame);
  }
  return {selected,same};
}

function range(frames:Candidate[],key:keyof FacePose) {
  const values=frames.map(f=>f[key]).sort((a,b)=>a-b);
  const trim=Math.floor(values.length*.06);
  return values[values.length-1-trim]-values[trim];
}
export function motionWindow(same:Candidate[],seconds:number) {
  const groups:Candidate[][]=[];
  for(const f of same){
    const last=groups.at(-1);
    if(!last || f.time-last.at(-1)!.time>.43) groups.push([f]);
    else last.push(f);
  }
  const spans=groups.flatMap(group=>group.map((first,i)=>{
    const run=group.slice(i).filter(f=>f.time-first.time<=6);
    const end=Math.min(seconds,run.at(-1)!.time+.1);
    const start=Math.max(first.time-.1,0);
    const motion:MotionTake={turn:range(run,'yaw'),nod:range(run,'pitch'),tilt:range(run,'roll'),
      smile:range(run,'smile'),brow:range(run,'brow')};
    return {start,end,motion,score:Math.min(6,end-start)+motion.smile+motion.brow*.5+Math.min(1,motion.turn/35)};
  }));
  return spans.filter(s=>s.end-s.start>=3).sort((a,b)=>b.score-a.score)[0];
}
