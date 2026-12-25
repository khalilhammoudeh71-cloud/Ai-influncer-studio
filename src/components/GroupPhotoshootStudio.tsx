import {portraitSource} from '../services/portraitSource';
import {resolvePortraitUrl} from '../services/workspaceMediaService';
import {groupPhotoModel} from '../../shared/studioRouting';
import {readMode} from './StudioRouting';
import { authFetch } from '../services/imageService';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, 
  Sparkles, 
  Camera, 
  CheckCircle2, 
  Loader2, 
  Wand2, 
  Image as ImageIcon, 
  Download, 
  Share2, 
  Layers,
  Sparkle,
  Plus,
  Check,
  User
} from 'lucide-react';
import { Persona } from '../types';
import { useCreatorProfile } from '../utils/creatorProfile';
import toast from 'react-hot-toast';

interface GroupPhotoshootStudioProps {
  personas: Persona[];
  activePersona: Persona;
}

const CROSSOVER_PRESETS = [
  {
    id: 'paris-fashion',
    title: 'Paris Fashion Week Runway',
    desc: 'High-fashion editorial posing on a cobblestone street near Eiffel Tower at sunset.',
    concept: 'Parisian high-fashion editorial magazine cover shoot',
    setting: 'Eiffel Tower cobblestone street during golden hour'
  },
  {
    id: 'met-gala',
    title: 'Met Gala Red Carpet',
    desc: 'Glamorous haute couture evening gowns/tuxedos under flashes of paparazzi lights.',
    concept: 'Met Gala red carpet arrival in haute couture fashion',
    setting: 'Metropolitan museum red carpet stairs with camera flashes'
  },
  {
    id: 'miami-yacht',
    title: 'Miami Luxury Yacht Party',
    desc: 'Chic summer resortwear on a luxury yacht overlooking Biscayne Bay.',
    concept: 'Summer luxury yacht lifestyle photoshoot',
    setting: 'Sleek white yacht deck overlooking turquoise ocean waters'
  },
  {
    id: 'cafe-date',
    title: 'Metropolitan Cafe Catch-up',
    desc: 'Casual luxury streetwear at an outdoor espresso bar in SoHo.',
    concept: 'Candid lifestyle coffee date photoshoot',
    setting: 'Outdoor European marble espresso table with fresh pastries'
  },
  {
    id: 'cyberpunk-night',
    title: 'Neon Cyberpunk Night Out',
    desc: 'Futuristic techwear with vibrant neon reflections on rainy street.',
    concept: 'Cyberpunk futuristic streetwear editorial',
    setting: 'Tokyo Shibuya crossing under rainy neon night lights'
  }
];

export default function GroupPhotoshootStudio({ personas, activePersona }: GroupPhotoshootStudioProps) {
  const [creatorProfile] = useCreatorProfile();
  const [selectedPersonaIds, setSelectedPersonaIds] = useState<string[]>(() => {
    if (personas.length >= 2) return [personas[0].id, personas[1].id];
    if (personas.length === 1) return creatorProfile.primaryPhoto ? [personas[0].id, 'creator'] : [personas[0].id];
    return [];
  });
  const [selectedPresetId, setSelectedPresetId] = useState(CROSSOVER_PRESETS[0].id);
  const [customConcept, setCustomConcept] = useState('');
  const [customSetting, setCustomSetting] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '9:16' | '16:9' | '4:5'>('1:1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [versions,setVersions]=useState<{original:string;corrected:string}|null>(null);
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null);

  const [guests,setGuests] = useState<{id:string;name:string;image:string}[]>([]);
  const [reading,setReading] = useState(false);
  const addGuest = async (file:File) => {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024)
      return toast.error('Choose a JPG, PNG or WebP up to 12 MB.');
    setReading(true);
    try {
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      try { canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height); }
      finally { bitmap.close(); }
      const image=canvas.toDataURL('image/jpeg',0.85);
      if (!image.startsWith('data:image/jpeg;') || image.length>1250000) throw new Error();
      const id=crypto.randomUUID();
      setGuests(prev=>[...prev,{id,name:'Guest',image}]);
      setSelectedPersonaIds(prev=>prev.length<3?[...prev,id]:prev);
    } catch { toast.error('Could not read that photo. Try a smaller JPG or PNG.'); }
    finally {setReading(false);}
  };

  const togglePersonaSelection = (id: string) => {
    if (selectedPersonaIds.includes(id)) {
      setSelectedPersonaIds(prev => prev.filter(pId => pId !== id));
    } else {
      if (selectedPersonaIds.length >= 3) {
        toast.error('You can select up to 3 participants for a photoshoot');
        return;
      }
      setSelectedPersonaIds(prev => [...prev, id]);
    }
  };

  const handleGeneratePhotoshoot = async () => {
    const selectedParticipants = selectedPersonaIds.map(id => {
      const guest=guests.find(g=>g.id===id);
      if (guest) return guest;
      if (id === 'creator') {
        return {
          id: 'creator',
          name: creatorProfile.name || 'Creator',
          visualStyle: creatorProfile.appearance || 'Charismatic stylish creator',

          image: creatorProfile.primaryPhoto,
        };
      }
      const found = personas.find(p => p.id === id);
      return found ? {
        id: found.id,
        name: found.name,
        visualStyle: found.visualStyle,

        image: found.referenceImage || found.avatar,
      } : null;
    }).filter(Boolean);

    if (selectedParticipants.some(p=>!p?.image)) {
      toast.error('Each participant needs a photo. Deselect anyone missing one.');
      return;
    }
    if (selectedParticipants.length < 2) {
      toast.error('Select at least 2 participants');
      return;
    }

    const preset = CROSSOVER_PRESETS.find(p => p.id === selectedPresetId);
    const concept = customConcept || preset?.concept || 'Fashion photoshoot';
    const setting = customSetting || preset?.setting || 'Studio lighting';

    setIsGenerating(true);
    setResultImageUrl(null);
    setVersions(null);
    toast.loading(`Creating group photo with ${selectedParticipants.map(p => p?.name).join(' & ')}...`, { id: 'group-shoot' });

    try {
      const participants = await Promise.all(selectedParticipants.map(async person => {
        if (!person) throw new Error('Please reselect the missing participant.');
        const saved = personas.find(p => p.id === person.id);
        const image = await portraitSource([person.image, saved?.avatar], resolvePortraitUrl);
        return {...person, image};
      }));
      const res = await authFetch('/api/multi-persona-photoshoot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personas: participants,
          modelId:groupPhotoModel(readMode(),aspectRatio),
          concept,
          setting,
          aspectRatio
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed multi-persona photoshoot');

      toast.loading('Checking each face on this device…', {id:'group-shoot'});
      let result=data.imageUrl;
      try {
        const {correctGroup}=await import('./groupCorrection');
        const correction=await correctGroup(result,participants.map(p=>p.image));
        if(correction.accepted.length){
          setVersions({original:result,corrected:correction.url});
          result=correction.url;
        }
      } catch {
        // A blocked remote image, uncertain detection or unavailable WASM
        // runtime must never discard a successful generation.
      }
      setResultImageUrl(result);
      toast.success(result===data.imageUrl?'Group photo ready':'Face correction applied', {id:'group-shoot'});
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Photoshoot generation failed', { id: 'group-shoot' });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="relative rounded-2xl bg-gradient-to-r from-teal-900/40 via-cyan-900/30 to-zinc-900 border border-teal-500/30 p-6 overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30 flex items-center gap-1">
                <Sparkles size={11} /> Group photo
              </span>
            </div>
            <h2 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
              Choose who’s in the photo
            </h2>
            <p className="text-xs text-zinc-400 max-w-xl mt-1">
              Mix saved personas with uploaded portraits. Use one person per photo and only photos you have permission to use.
            </p>
          </div>
          <button
            onClick={handleGeneratePhotoshoot}
            disabled={isGenerating || reading || selectedPersonaIds.length < 2}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white font-black text-xs uppercase tracking-wider hover:opacity-90 transition-all shadow-lg shadow-teal-500/20 flex items-center gap-2 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
            {isGenerating ? 'Generating Group Shot...' : 'Generate Crossover Shoot'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Config Panel */}
        <div className="lg:col-span-2 space-y-6">
          {/* Persona & Creator Selection */}
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
                <Users size={14} /> 1. Select Participants ({selectedPersonaIds.length}/3)
              </h3>
              <span className="text-[11px] text-zinc-400">Pick 2 or 3 people</span>
            </div>

            <label className="block text-sm">
              Upload a portrait
              <input type="file" className="block w-full my-2" accept="image/jpeg,image/png,image/webp"
                disabled={reading || isGenerating || guests.length>=3 || selectedPersonaIds.length>=3}
                onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void addGuest(file)}}/>
              <span className="text-xs text-zinc-400">{selectedPersonaIds.length>=3?'Deselect someone to make room.':'JPG, PNG or WebP up to 12 MB. Selected photos go to the image provider when you generate.'}</span>
            </label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {guests.map(g=><div key={g.id} className="rounded-xl border border-white/20 p-2">
                <button type="button" className="flex items-center gap-2" aria-pressed={selectedPersonaIds.includes(g.id)} onClick={()=>togglePersonaSelection(g.id)}>
                  <img className="size-12 rounded-lg object-cover" src={g.image} alt="Uploaded portrait"/>
                  {selectedPersonaIds.includes(g.id)?'Selected':'Select'}
                </button>
                <button type="button" className="text-xs underline" onClick={()=>{
                  setGuests(prev=>prev.filter(item=>item.id!==g.id));
                  setSelectedPersonaIds(prev=>prev.filter(id=>id!==g.id));
                }}>Remove photo</button>
              </div>)}
              {/* Creator Card */}
              <button
                type="button"
                onClick={() => togglePersonaSelection('creator')}
                className={`relative flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedPersonaIds.includes('creator')
                    ? 'bg-[#E7C477]/15 border-[#E7C477]/50 shadow-md shadow-amber-950/30'
                    : 'bg-white/[0.02] border-white/5 opacity-60 hover:opacity-100 hover:border-[#E7C477]/30'
                }`}
              >
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-gradient-to-br from-[#E7C477] to-amber-600 flex items-center justify-center text-zinc-950 shrink-0 border border-[#E7C477]/40 shadow-sm">
                  {creatorProfile.primaryPhoto ? (
                    <img src={creatorProfile.primaryPhoto} alt="Creator" className="w-full h-full object-cover" />
                  ) : (
                    <User size={18} className="text-zinc-950" />
                  )}
                </div>
                <div className="overflow-hidden">
                  <div className="flex items-center gap-1">
                    <h4 className="text-xs font-bold text-white truncate">{creatorProfile.name || 'You (Creator)'}</h4>
                  </div>
                  <p className="text-[10px] text-[#F2D58D] truncate">⭐ Creator Profile</p>
                </div>
                {selectedPersonaIds.includes('creator') && (
                  <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#E7C477] text-zinc-950 flex items-center justify-center font-bold">
                    <Check size={10} />
                  </div>
                )}
              </button>

              {/* Persona Cards */}
              {personas.map(p => {
                const isSelected = selectedPersonaIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePersonaSelection(p.id)}
                    className={`relative flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected 
                        ? 'bg-teal-500/15 border-teal-500/50 shadow-md shadow-teal-500/10'
                        : 'bg-white/[0.02] border-white/5 opacity-60 hover:opacity-100 hover:border-white/20'
                    }`}
                  >
                    <img
                      src={p.avatar || p.referenceImage || 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1'}
                      alt={p.name}
                      className="w-10 h-10 rounded-lg object-cover border border-white/10"
                    />
                    <div className="overflow-hidden">
                      <h4 className="text-xs font-bold text-white truncate">{p.name}</h4>
                      <p className="text-[10px] text-zinc-400 truncate">{p.niche}</p>
                    </div>
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-teal-500 text-white flex items-center justify-center">
                        <Check size={10} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Crossover Presets */}
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
              <Camera size={14} /> 2. Crossover Concept Presets
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CROSSOVER_PRESETS.map(preset => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => { setSelectedPresetId(preset.id); setCustomConcept(''); setCustomSetting(''); }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'bg-teal-500/15 border-teal-500/50 shadow-md shadow-teal-500/10'
                        : 'bg-white/[0.02] border-white/5 hover:border-white/20'
                    }`}
                  >
                    <h4 className="text-xs font-bold text-white mb-1 flex items-center justify-between">
                      {preset.title}
                      {isSelected && <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">ACTIVE</span>}
                    </h4>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{preset.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio Picker */}
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={14} /> 3. Canvas Aspect Ratio
            </h3>
            <div className="flex gap-2">
              {(['1:1', '9:16', '16:9', '4:5'] as const).map(ratio => (
                <button
                  key={ratio}
                  onClick={() => setAspectRatio(ratio)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${
                    aspectRatio === ratio
                      ? 'bg-teal-500/20 border-teal-500 text-teal-300'
                      : 'bg-white/[0.02] border-white/5 text-zinc-400 hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Result Output */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <ImageIcon size={14} className="text-teal-400" /> Crossover Photo Canvas
            </h3>

            {isGenerating ? (
              <div className="aspect-square rounded-xl bg-black/40 border border-white/10 flex flex-col items-center justify-center p-6 text-center gap-3">
                <Loader2 size={32} className="text-teal-400 animate-spin" />
                <p className="text-xs font-bold text-zinc-300">Creating your group photo…</p>
                <p className="text-[10px] text-zinc-500">Using your selected portraits</p>
              </div>
            ) : resultImageUrl ? (
              <div className="space-y-3">
                <div className="relative aspect-square rounded-xl overflow-hidden border border-teal-500/30 group">
                  <img src={resultImageUrl} alt="Group photoshoot result" className="w-full h-full object-contain" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 px-1">
                    <a
                      href={resultImageUrl}
                      download="crossover-photoshoot.png"
                      className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-md"
                    >
                      <Download size={14} /> Download
                    </a>
                  <span className="flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 size={12} /> {versions ? resultImageUrl===versions.original?'Original':'Face correction applied' : 'Group photo ready'}
                  </span>
                  {versions && <button type="button" className="rounded-lg border border-teal-500/40 px-3 py-2 text-teal-200"
                    onClick={()=>setResultImageUrl(resultImageUrl===versions.original?versions.corrected:versions.original)}>
                    {resultImageUrl===versions.original?'Show corrected':'Show original'}
                  </button>}
                </div>
              </div>
            ) : (
              <div className="aspect-square rounded-xl bg-black/40 border border-dashed border-white/10 flex flex-col items-center justify-center p-6 text-center text-zinc-500 gap-2">
                <Users size={32} className="text-zinc-600 mb-1" />
                <p className="text-xs font-bold text-zinc-400">No Crossover Shot Generated Yet</p>
                <p className="text-[11px] text-zinc-500 max-w-[200px]">Choose two or three people and generate a group photo.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
