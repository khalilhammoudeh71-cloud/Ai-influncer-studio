// Measured from a single source frame. Only the optional silent take contains video.
export type FacePose = {yaw:number; pitch:number; roll:number; smile:number; brow:number; jaw:number};
export type MotionTake = {turn:number; nod:number; tilt:number; smile:number; brow:number; clip?:string};
export type VideoCapture = FacePose & {time:number; motion?:MotionTake};

export function normalizeCapture(value:unknown):VideoCapture | undefined {
  if (value===undefined) return;
  const check=(n:unknown,min:number,max:number)=>{
    if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max) throw Error('Invalid video reference measurements.');
    return n;
  };
  if(!value || typeof value!=='object') throw Error('Invalid video reference.');
  const v=value as VideoCapture;
  const frame:VideoCapture={time:check(v.time,0,1e7),yaw:check(v.yaw,-180,180),pitch:check(v.pitch,-180,180),
    roll:check(v.roll,-180,180),smile:check(v.smile,0,1),brow:check(v.brow,0,1),jaw:check(v.jaw,0,1)};
  const m=v.motion;
  if(m) {
    frame.motion={turn:check(m.turn,0,360),nod:check(m.nod,0,360),tilt:check(m.tilt,0,360),
      smile:check(m.smile,0,1),brow:check(m.brow,0,1)};
    if(m.clip!==undefined) {
      if(typeof m.clip!=='string'|| !/^supabase-media:\/\/[a-zA-Z0-9_-]+\/video\/[0-9a-f]{64}\.mp4$/.test(m.clip))
        throw Error('Choose a saved motion clip from your own workspace.');
      frame.motion.clip=m.clip;
    }
  }
  return frame;
}

type Sample = {approved:boolean;capture?:VideoCapture};
export function motionSample(refs?:Sample[]) {
  return refs?.find(ref=>ref.approved && ref.capture?.motion?.clip)?.capture?.motion?.clip;
}

// Only use bounded descriptions generated from observed ranges. Don't add free text or media URLs.
export function performanceCue(refs?:Sample[]) {
  const m=refs?.find(ref=>ref.approved && ref.capture?.motion)?.capture?.motion;
  if(!m) return '';
  const gestures=[
    m.turn>=35?'broad head turns':m.turn>=10?'small head turns':'a steady head position',
    m.nod>=10?'occasional nods':'',
    m.tilt>=9?'a slight head tilt':'',
    m.smile>.45?'a broad smile':m.smile>.15?'a subtle smile':'',
    m.brow>.25?'expressive eyebrow lifts':'',
  ].filter(Boolean);
  return 'When consistent with the requested action and emotion, match the subject’s recorded mannerisms: '+gestures.join(', ')+'.';
}
