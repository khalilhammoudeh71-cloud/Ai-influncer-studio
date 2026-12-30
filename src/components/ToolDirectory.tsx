import ToolPreview from './ToolPreview';
import React from 'react';
import { Camera, Wand2, Shirt, Clapperboard, UserRound, PenLine, Briefcase, LayoutGrid, History, Calculator, Star, AudioLines, Mic, Library, type LucideIcon } from 'lucide-react';
import { shelves, shelvesForMedia } from './toolCatalog';
import { editingTools, type ToolMedia } from './editingTools';


type Entry = { id: string; icon: LucideIcon; demoBefore?: string; demoAfter?: string };
type Props = {
  media?: ToolMedia;
  entries: readonly Entry[];
  favorites: string[];
  recent: string[];
  toggle: (id: string) => void;
  open: (id: string) => void;

  filter: string;
  change: (value: string) => void;
};

const categoryIcons: Record<string, LucideIcon> = {
  All: LayoutGrid, Photography: Camera, 'Photo editing': Wand2, Style: Shirt,
  'Video & voice': Clapperboard, Persona: UserRound, Content: PenLine, Business: Briefcase,
  Speech: Mic, Audio: AudioLines, Voices: Library,
};

export default function ToolDirectory({media, entries, favorites, recent, toggle, open, filter, change}: Props) {

  const visible = media ? shelvesForMedia(media) : shelves;
  const categories = [...new Set(visible.map(s => s.category))];
  const all = visible.flatMap(s => s.cards);
  const groups = filter === 'Favorites' || filter === 'Recent'
    ? [{category: filter, group: filter, cards: (filter === 'Favorites' ? favorites : recent).flatMap(id => all.filter(card => card[0] === id))}]
    : visible.filter(s => filter === 'All' || filter === s.category);
  return <div className="studio-directory" data-media={media}>
    <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
      <h1 className="text-2xl font-semibold tracking-tight">{media ? editingTools[media].label : 'Creative toolkit'}</h1>
      <div className="directory-actions">
        {['Favorites', 'Recent'].map(name => {
          const Icon = name === 'Favorites' ? Star : History;
          return <button key={name} type="button" aria-pressed={filter === name}
            onClick={() => change(filter === name ? 'All' : name)}>
            <Icon size={16} aria-hidden="true"/>{name}
          </button>;
        })}

      </div>
    </div>
    <nav aria-label="Tool categories" className="directory-categories">
      {['All', ...categories].map(name => {
        const Icon = categoryIcons[name] ?? LayoutGrid;
        return <button key={name} type="button" className="directory-tab" aria-pressed={filter === name} onClick={() => change(name)}>
          <Icon size={21} strokeWidth={1.7} aria-hidden="true"/>{name}
        </button>;
      })}
    </nav>
    {groups.map(({category, group, cards}, index) => <section key={group} className="mt-6" aria-label={group}>
      {groups[index-1]?.category !== category && <h2 className="text-xl font-semibold">{category}</h2>}
      {group !== category && <h3 className="mt-1 text-sm text-[var(--text-secondary)]">{group}</h3>}
      {!cards.length && <p className="py-5 text-sm">{filter === 'Favorites' ? 'Select the star on a tool to keep it here.' : 'Tools you open will appear here.'} <button className="underline" onClick={() => change('All')}>Browse all tools</button></p>}
      <div className="directory-grid">
        {cards.map(([id,title,summary,,photo]) => {
          const entry = entries.find(x => x.id === id);
          const Icon = entry?.icon ?? Calculator;
          const img = photo || entry?.demoAfter;
          const before = !photo ? entry?.demoBefore : undefined;
          const saved = favorites.includes(id);
          return <article key={id} className="directory-card">
            <button type="button" data-tool={id} className="directory-open" onClick={() => open(id)} aria-label={title} aria-describedby={'summary-'+id}>
              <ToolPreview id={id} img={img} before={before} Icon={Icon}/>
              <span className="directory-title">{title}</span>
              <span id={'summary-'+id} className="directory-summary">{summary}</span>
            </button>
            <button type="button" aria-label={saved ? 'Remove '+title+' from favorites' : 'Add '+title+' to favorites'} aria-pressed={saved} className="directory-star" onClick={() => toggle(id)}><Star size={17} fill={saved ? 'currentColor' : 'none'}/></button>
          </article>;
        })}
      </div>
    </section>)}
  </div>;
}
