import React from 'react';
import { Camera, Wand2, Shirt, Clapperboard, UserRound, PenLine, Briefcase, LayoutGrid, History, Calculator, Star, ArrowUpRight, ChevronDown, type LucideIcon } from 'lucide-react';
import { shelves } from './toolCatalog';


type Entry = { id: string; icon: LucideIcon; demoBefore?: string; demoAfter?: string };
type Props = {
  entries: readonly Entry[];
  favorites: string[];
  recent: string[];
  toggle: (id: string) => void;
  open: (id: string) => void;
  examples: boolean; setExamples: (show:boolean) => void;
  filter: string;
  change: (value: string) => void;
};
const categories = [...new Set(shelves.map(s => s.category))];

const categoryIcons: Record<string, LucideIcon> = {
  All: LayoutGrid, Photography: Camera, 'Photo editing': Wand2, Style: Shirt,
  'Video & voice': Clapperboard, Persona: UserRound, Content: PenLine, Business: Briefcase,
};

export default function ToolDirectory({entries, favorites, recent, toggle, open, filter, change, examples, setExamples}: Props) {

  const all = shelves.flatMap(s => s.cards);
  const groups = filter === 'Favorites' || filter === 'Recent'
    ? [{category: filter, group: filter, cards: (filter === 'Favorites' ? favorites : recent).flatMap(id => all.filter(card => card[0] === id))}]
    : shelves.filter(s => filter === 'All' || filter === s.category);
  return <div className="studio-directory">
    <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
      <h1 className="text-2xl font-semibold tracking-tight">Creative toolkit</h1>
      <div className="directory-actions">
        {['Favorites', 'Recent'].map(name => {
          const Icon = name === 'Favorites' ? Star : History;
          return <button key={name} type="button" aria-pressed={filter === name}
            onClick={() => change(filter === name ? 'All' : name)}>
            <Icon size={16} aria-hidden="true"/>{name}
          </button>;
        })}
      <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
        <input className="accent-[#e7c477] size-4" type="checkbox" checked={examples} onChange={e => setExamples(e.target.checked)} />
        Show all examples
      </label>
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
        {cards.map(([id,title,summary,example,photo]) => {
          const entry = entries.find(x => x.id === id);
          const Icon = entry?.icon ?? Calculator;
          const img = photo || entry?.demoAfter;
          const before = id === 'compare' ? photo : !photo ? entry?.demoBefore : undefined;
          const after = id === 'compare' ? '/demo/beautify_after.png' : img;
          const pair = before && after && before !== after && !after.endsWith('.mp4');
          const saved = favorites.includes(id);
          return <article key={id} className="directory-card">
            <button type="button" data-tool={id} className="directory-open" onClick={() => open(id)} aria-label={title} aria-describedby={'summary-'+id}>
              {img && <span className="directory-photo" aria-hidden="true">
                {pair ? [before, after].map((src, i) => <span key={src}>
                  <img loading="lazy" decoding="async" alt="" src={src}/>
                  <span className="directory-badge">{i ? 'After' : 'Before'}</span>
                </span>) : <img loading="lazy" decoding="async" alt="" src={img}/>}
              </span>}
              <span className="directory-title">{!img && <Icon size={22} aria-hidden="true"/>}{title}</span>
              <span id={'summary-'+id} className="directory-summary">{summary}</span>
            </button>
            <button type="button" aria-label={saved ? 'Remove '+title+' from favorites' : 'Add '+title+' to favorites'} aria-pressed={saved} className="directory-star" onClick={() => toggle(id)}><Star size={17} fill={saved ? 'currentColor' : 'none'}/></button>
            <div className="directory-footer"><details key={String(examples)} open={examples}>
              <summary>Example <ChevronDown size={14}/></summary>
              <p className="pt-1 pb-3 text-sm text-[var(--text-secondary)]">{example}</p>
            </details>
            <button type="button" aria-label={'Open '+title} onClick={() => open(id)} className="directory-link">Open <ArrowUpRight size={14}/></button></div>
          </article>;
        })}
      </div>
    </section>)}
  </div>;
}
