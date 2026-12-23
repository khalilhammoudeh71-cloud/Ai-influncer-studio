import React, {useEffect, useRef, useState} from 'react';
import {Pause, Play} from 'lucide-react';
import './WelcomeGallery.css';

type Showcase = {
  category: string;
  slides: [image: string, title: string, description: string][];
};

const showcases: Showcase[] = [
  {category:'Photography', slides:[
    ['shoot','A coordinated photoshoot','One scene becomes nine shots, from a wide view of the location to a close-up of a watch.'],
    ['camera-angles','A change of perspective','The same portrait can be seen from the side, from above or from a lower angle.'],
    ['group-photoshoot','A shared scene','Separate portraits come together in one group photo with matching light and surroundings.'],
    ['scene','A familiar setting','A location photo sets the backdrop and lighting for a new portrait.'],
  ]},
  {category:'Style & editing', slides:[
    ['virtual-tryon','A virtual fitting','A garment photo shows how a new outfit would look on the same person.'],
    ['hair','A new hairstyle','A single portrait becomes a set of different cuts and colors to compare.'],
    ['skin-enhancer','Portrait retouching','Selective retouching softens skin while keeping the eyes and hair sharp.'],
    ['bg-remover','A clean cutout','The background disappears, leaving a subject ready for a new setting.'],
  ]},
  {category:'Video & voice', slides:[
    ['talk','A talking portrait','A still photo comes to life with expressions and lip movements timed to a script.'],
    ['voice','Voiceovers','A written script becomes spoken narration for a reel, tutorial or product demo.'],
    ['story','A visual story','Short scene descriptions become a sequence of images or video clips.'],
    ['motion','Motion transfer','A reference video guides how a character moves in a new clip.'],
  ]},
  {category:'Campaigns', slides:[
    ['product-studio','Product photography','A simple bottle photo becomes a campaign image with styled lighting and a new backdrop.'],
    ['carousel-creator','Swipeable posts','Photos and editable text come together in a series of slides for a social post.'],
    ['planner','A content calendar','Upcoming posts are organized by date so you can see a week of content at a glance.'],
    ['media-kit','A creator media kit','A creator profile, audience details and rates come together for potential brand partners.'],
  ]},
];

function Demo({showcase,delay}:{showcase:Showcase;delay:number}){
  const {category,slides}=showcase;
  const root=useRef<HTMLElement>(null);
  const [index,select]=useState(0);
  const [paused,pause]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible,show]=useState(false);
  const [hovered,hover]=useState(false);

  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting),{threshold:0.3});
    observer.observe(root.current!);
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop=()=>{if(motion.matches)pause(true)};
    motion.addEventListener('change',stop);
    return ()=>{observer.disconnect();motion.removeEventListener('change',stop)};
  },[]);
  useEffect(()=>{
    if(paused||hovered||!visible)return;
    const timer=window.setInterval(()=>{
      if(!document.hidden)select(i=>(i+1)%slides.length);
    },delay);
    return ()=>window.clearInterval(timer);
  },[paused,hovered,visible,delay,slides.length]);

  return <article ref={root} aria-label={category} aria-roledescription="carousel"
    onPointerEnter={e=>{if(e.pointerType==='mouse')hover(true)}} onPointerLeave={()=>hover(false)}>
    <div className="demo-images">
      {slides.map(([image],i)=><img key={image} src={'/gallery/'+image+'.jpg'} data-image={image}
        alt="" aria-hidden={index!==i} loading="lazy" decoding="async"/>)}
      <button type="button" className="demo-play" aria-label={(paused?'Play ':'Pause ')+category+' slideshow'}
        onClick={()=>pause(!paused)}>{paused?<Play size={14}/>:<Pause size={14}/>}</button>
    </div>
    <div className="demo-strip">
      <h3>{category}</h3>
      <div>{slides.map(([image,title],i)=><button key={image} type="button" aria-label={'Show '+title}
        aria-pressed={index===i} onClick={()=>{select(i);pause(true)}}/>)}</div>
    </div>
    <div className="demo-captions" aria-live={paused?'polite':'off'}>
      {slides.map(([image,title,description],i)=><div key={image} aria-hidden={index!==i}>
        <h4>{title}</h4><p>{description}</p>
      </div>)}
    </div>
  </article>;
}

export default function WelcomeGallery(){
  return <section id="features-anchor" className="welcome-workflow" aria-labelledby="workflow-title">
    <div className="welcome-section-heading"><h2 id="workflow-title">What you can create</h2></div>
    <div className="welcome-gallery">
      {showcases.map((showcase,i)=><Demo key={showcase.category} showcase={showcase} delay={6500+i*1250}/>)}
    </div>
  </section>;
}
