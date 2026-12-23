import React, {useState} from 'react';
import {Plus} from 'lucide-react';
import {shelves, type ToolCard} from './toolCatalog';
import './WelcomeGallery.css';

const studio: ToolCard[] = [
  ['create-persona','Create a persona','Give your influencer a face, a name and a personality.','Start with a travel creator who shares weekend city guides.'],
  ['create-image','Image Studio','Turn a description into a photo of your influencer.','Try a street portrait in Tokyo after the rain.'],
  ['create-video','Video Studio','Create a clip from a photo or a written scene.','Start with a portrait and describe a slow camera push.'],
  ['planner','Content planner','Organize upcoming posts on a calendar.','Plan a week of photos, reels and voiceovers.'],
];
const groups = [{category:'Studio',cards:studio}, ...shelves];
const categories = [...new Set(groups.map(g=>g.category))];
const all = groups.flatMap(g=>g.cards);
const picks = ['create-persona','shoot','create-video','virtual-tryon','face-swap','talk','product-studio','voice','camera-angles','3d-studio','story','planner'];
const featured = picks.flatMap(id=>all.filter(card=>card[0]===id));

export default function WelcomeGallery(){
  const [filter,select]=useState('Featured');
  const cards=filter==='Featured'?featured:filter==='All'?all:groups.filter(g=>g.category===filter).flatMap(g=>g.cards);
  return <section id="features-anchor" className="welcome-workflow" aria-labelledby="workflow-title">
    <div className="welcome-section-heading">
      <h2 id="workflow-title">Explore the studio</h2>
      <p>Browse {all.length} tools for creating, editing and planning content. Select a thumbnail to see an example.</p>
    </div>
    <div role="group" aria-label="Filter studio tools" className="welcome-filters">
      {['Featured','All',...categories].map(name=><button type="button" key={name}
        aria-pressed={filter===name} onClick={()=>select(name)}>{name}</button>)}
    </div>
    <div className="welcome-gallery" key={filter}>
      {cards.map(([id,title,description,example])=><details key={id} data-tool={id}>
        <summary>
          <img loading="lazy" decoding="async" src={'/gallery/'+id+'.jpg'} alt="" />
          <span>{title}<Plus aria-hidden="true" size={18}/></span>
        </summary>
        <p>{description}</p>
        <p>{example}</p>
      </details>)}
    </div>
  </section>;
}
