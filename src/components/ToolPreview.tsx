import React from 'react';
import { type LucideIcon } from 'lucide-react';

const paired = ['retake','ink','look','shoot','bg-remover'];
const sequences: Record<string,string[]> = {
  time:['1920s','1970s','Future'], places:['Paris','Bali','Alps'], day:['Morning','Afternoon','Evening'],
  story:['01','02','03'], closet:['Outerwear','Denim','Accessories']
};
const samples: Record<string,string[]> = {
  'viral-hooks':['What if…','Three ways to…'], 'ab-tester':['A   Try this','B   Here’s how'],
  'platform-adapter':['One post','Reel  ·  Thread  ·  Story'], 'repurpose-studio':['Interview','Clips  ·  Quotes  ·  Posts'],
  'comment-intelligence':['Where is this?','Reply to a fan'], 'collab-engine':['Creator A','Creator B'],
  quote:['Creative fee','Usage rights'], 'brand-deal':['Deliverables','Exclusivity'],
  'media-kit':['Profile','Audience  ·  Rates'], 'avatar-profiler':['Interests','Habits'],
  'dream-collab':['Your niche','Brand matches']
};
function Clip({index,second=false}:{index:number;second?:boolean}) {
  const ref=React.useRef<HTMLVideoElement>(null);
  React.useEffect(()=>{
    const video=ref.current!;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false;
    function sync(){
      if(!visible || motion.matches || document.hidden) video.pause();
      else void video.play().catch(()=>{ /* Keep the poster when autoplay is blocked. */ });
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(video);
    motion.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    return ()=>{observer.disconnect();motion.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);video.pause()};
  },[]);
  return <video ref={ref} poster={`/toolkit/showcase-${index}-${second?2:0}.jpg`} muted playsInline preload="none"
    loop src={index===1 ? `/toolkit/part${second?1:0}.mp4` : '/demo-assets/showcase-3.mp4'}/>;
}
export default function ToolPreview({id,img,before,Icon}:{id:string;img?:string;before?:string;Icon:LucideIcon}){
  const photo=(i:number)=> <img loading="lazy" alt="" src={`/toolkit/${id}${i}.jpg`}/>;
  const badge=(text:string)=><span className="directory-badge">{text}</span>;
  let content:React.ReactNode;
  if(id==='conversation') content=<><span><img loading="lazy" alt="" src="/examples/influencer1.png"/>{badge('Speaker 1')}</span><span><img loading="lazy" alt="" src="/examples/influencer2.png"/>{badge('Speaker 2')}</span></>;
  else if(id==='video-repair') content=<span><Clip index={3}/>{badge('Scan for glitches')}</span>;
  else if(id==='video-retake') content=<><span><Clip index={1}/>{badge('Original')}</span><span><Clip index={3}/>{badge('New clip')}</span></>;
  else if(id==='extend-video') content=<><span><Clip index={1}/>{badge('Original')}</span><span><Clip index={1} second/>{badge('Continuation')}</span></>;
  else if(id==='frame') content=<><span><Clip index={3}/>{badge('Clip')}</span><span className="frame-strip">{[0,1,2,3].map(i=><img key={i} loading="lazy" alt="" src={`/toolkit/showcase-3-${i}.jpg`}/>)}</span></>;
  else if(id==='product-studio') content=<><span>{photo(0)}{badge('Product')}</span><span>{photo(1)}{badge('Ad')}</span></>;
  else if(sequences[id]) content=sequences[id].map((label,i)=><span key={label}>{photo(i)}{badge(label)}</span>);
  else if(['hair','batch-face-swap','group-photoshoot'].includes(id)) content=<>{photo(0)}{photo(1)}</>;
  else if(paired.includes(id)|| (before && img && before!==img && !img.endsWith('.mp4'))) content=[0,1].map(i=><span key={i}>
    {paired.includes(id)?photo(i):<img loading="lazy" alt="" src={i?img:before}/>}
    {badge(i?'After':'Before')}</span>);
  else if(img && !img.endsWith('.mp4')) content=<img loading="lazy" alt="" src={img}/>;
  else return <span className="tool-illustration" aria-hidden="true"><Icon size={38} strokeWidth={1.4}/><span>{samples[id]?.map(line=><span key={line}>{line}</span>)}</span></span>;
  return <span className="directory-photo" aria-hidden="true">{content}</span>;
}
