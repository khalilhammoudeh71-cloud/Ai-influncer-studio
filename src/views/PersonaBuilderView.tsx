import { GrokClonePanel } from '../components/GrokClonePanel';
import {readMode} from '../components/StudioRouting';
import {automatic} from '../../shared/studioRouting';
import { DEFAULT_IMAGE_MODEL_ID } from '../../shared/mediaDefaults';
import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Save, Sparkles, Upload, X, Info, Image as ImageIcon, Video, Mic, Volume2, MessageSquare, Plus, Check, Camera, Diamond, Dumbbell, ShoppingBag, Briefcase, Activity, Sliders, Loader2 } from 'lucide-react';
import { Persona } from '../types';
import { generateImage } from '../services/imageService';
import { identitySheetPlaceholders } from '../data/demoAssets';
import { useProMode, ProModeToggle } from '../utils/useProMode';

interface PersonaBuilderViewProps {
  persona: Persona;
  onChange: (p: Persona) => void;
  onSave: (p: Persona) => void;
  onCancel: () => void;
}

const PERSONA_TYPES = [
  { id: 'luxury', label: 'Luxury\nInfluencer', icon: Diamond },
  { id: 'fitness', label: 'Fitness\nCreator', icon: Dumbbell },
  { id: 'fashion', label: 'Fashion\nModel', icon: ShoppingBag },
  { id: 'ugc', label: 'UGC\nCreator', icon: MessageSquare },
  { id: 'professional', label: 'Professional', icon: Briefcase },
  { id: 'healthcare', label: 'Dental /\nHealthcare', icon: Activity },
  { id: 'custom', label: 'Custom', icon: Sliders }
];

export default function PersonaBuilderView({ persona: initialPersona, onChange, onSave, onCancel }: PersonaBuilderViewProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [isPro, togglePro] = useProMode();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);
  const [persona, setPersona] = useState<Persona>(initialPersona);
  const [selectedType, setSelectedType] = useState(() => {
    const type = PERSONA_TYPES.find(t => initialPersona.niche?.toLowerCase().includes(t.id));
    return type ? type.id : 'luxury';
  });
  const [isGeneratingAngles, setIsGeneratingAngles] = useState(false);
  const [realAngles, setRealAngles] = useState<Record<string, string>>({});
  const [generatingLabels, setGeneratingLabels] = useState<Set<string>>(new Set());
  const [generatedCount, setGeneratedCount] = useState(0);

  useEffect(() => {
    setPersona(initialPersona);
  }, [initialPersona.id]);

  const generateAngles = async () => {
    const baseImage = persona.referenceImage || "/sample_persona_portrait.jpg";
    setIsGeneratingAngles(true);
    setGeneratedCount(0);
    setGeneratingLabels(new Set([
      "Front Portrait", "Three-Quarter Left", "Three-Quarter Right", "Profile Left",
      "Profile Right", "Eye Level", "Over-the-Shoulder", "High Angle", "Low Angle"
    ]));

    const targetAngles = [
      { label: "Front Portrait", p: "Direct frontal view. Maintain the exact same facial features, bone structure, and expression as the reference. Identical identity." },
      { label: "Three-Quarter Left", p: "Three-quarter view turned 45 degrees left. Maintain the exact same facial features and identity as the reference." },
      { label: "Three-Quarter Right", p: "Three-quarter view turned 45 degrees right. Maintain the exact same facial features and identity as the reference." },
      { label: "Profile Left", p: "90-degree full side profile view looking left. Maintain the exact same identity." },
      { label: "Profile Right", p: "90-degree full side profile view looking right. Maintain the exact same identity." },
      { label: "Eye Level", p: "Direct eye level portrait looking at the camera. Maintain the exact same identity." },
      { label: "Over-the-Shoulder", p: "Over the shoulder shot looking back at the camera. Maintain the exact same identity." },
      { label: "High Angle", p: "High angle shot looking slightly down at the subject. Maintain the exact same identity." },
      { label: "Low Angle", p: "Low angle shot from below looking up at the subject. Maintain the exact same identity." }
    ];

    // Helper for robust multi-model fallback cascade
    const generateWithModelCascade = async (targetPersona: any, chatPrompt: string) => {
      const modelId=automatic('image',readMode(),false);
      const res = await generateImage({
        persona: targetPersona,
        modelId,
        chatPrompt,
        identityLock: true,
        imageWeight: 1.0,
        aspectRatio: '3:4',
        isChatContext: true
      });
      const url = Array.isArray(res) ? res[0]?.imageUrl : res.imageUrl;
      if (url) return url;
      throw Error('No reference image was returned.');
    };

    let anchorImage = baseImage;
    try {
      const url = await generateWithModelCascade(
        { ...persona, referenceImage: baseImage },
        "A professional studio portrait of the woman in the attached photo. She is looking directly at the camera. PURE WHITE BACKGROUND. No seatbelt, no car. She is wearing a white top. Maintain her exact facial features and identity. High resolution."
      );
      if (url) {
        anchorImage = url;
        setRealAngles(prev => ({ ...prev, "Front Portrait": url }));
        setGeneratingLabels(prev => { const next = new Set(prev); next.delete("Front Portrait"); return next; });
        setGeneratedCount(prev => prev + 1);
      }
    } catch (err) {
      console.error('[IdentitySheet] Anchor generation failed:', err);
      setGeneratingLabels(prev => { const next = new Set(prev); next.delete("Front Portrait"); return next; });
      setGeneratedCount(prev => prev + 1);
    }

    // PHASE 2: Generate all other angles using the new Anchor
    const otherAngles = targetAngles.filter(a => a.label !== "Front Portrait");
    for (const angle of otherAngles) {
      try {
        const imageUrl = await generateWithModelCascade(
          { ...persona, referenceImage: anchorImage },
          `Using the attached anchor image as the 100% identity reference: ${angle.p}. Maintain identical face, white outfit, and pure white background.`
        );
        if (imageUrl) {
          setRealAngles(prev => ({ ...prev, [angle.label]: imageUrl }));
        }
        setGeneratingLabels(prev => { const next = new Set(prev); next.delete(angle.label); return next; });
        setGeneratedCount(prev => prev + 1);
      } catch (err) {
        console.error('[IdentitySheet] Error generating angle:', angle.label, err);
        setGeneratingLabels(prev => { const next = new Set(prev); next.delete(angle.label); return next; });
        setGeneratedCount(prev => prev + 1);
      }
    }

    setIsGeneratingAngles(false);
    setGeneratingLabels(new Set());
  };
  
  // Handlers for inputs
  const updateField = (field: keyof Persona, value: any) => {
    const updated = { ...persona, [field]: value };
    setPersona(updated);
    if (onChange) onChange(updated);
  };

  const handleToneRemove = (t: string) => {
    const tones = (persona.tone || '').split(',').map(s => s.trim()).filter(Boolean);
    updateField('tone', tones.filter(tone => tone !== t).join(', '));
  };

  const handleToneAdd = () => {
    const newTone = prompt('Enter a new tone trait:');
    if (newTone && newTone.trim()) {
      const currentTones = (persona.tone || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!currentTones.includes(newTone.trim())) {
        updateField('tone', [...currentTones, newTone.trim()].join(', '));
      }
    }
  };

  const compressImage = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        try {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX_SIZE = 400;
            let width = img.width;
            let height = img.height;
            if (width > height) {
              if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
            } else {
              if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.8));
            } else {
              resolve(reader.result as string);
            }
          };
          img.onerror = () => resolve(reader.result as string);
          img.src = reader.result as string;
        } catch {
          resolve(reader.result as string);
        }
      };
      reader.readAsDataURL(file);
    });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const compressed = await Promise.all(files.map(compressImage));
    const [primary, ...extras] = compressed;
    const existingExtras = persona.additionalReferenceImages || [];
    const updated = {
      ...persona,
      referenceImage: persona.referenceImage ? persona.referenceImage : primary,
      additionalReferenceImages: persona.referenceImage ? [...existingExtras, primary, ...extras] : [...existingExtras, ...extras],
    };
    setPersona(updated);
    if (onChange) onChange(updated);
    e.target.value = '';
  };

  const handleVoiceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const updated = {
        ...persona,
        voiceId: '', voiceName: '', voiceSampleUrl: dataUrl,
        voiceEngine: 'omnivoice'
      };
      setPersona(updated);
      if (onChange) onChange(updated);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const removeReferenceImage = (index: number) => {
    let updated: Persona;
    if (index === -1) {
      // Removing primary
      const extras = persona.additionalReferenceImages || [];
      if (extras.length > 0) {
        updated = { ...persona, referenceImage: extras[0], additionalReferenceImages: extras.slice(1) };
      } else {
        updated = { ...persona, referenceImage: undefined };
      }
    } else {
      const extras = [...(persona.additionalReferenceImages || [])];
      extras.splice(index, 1);
      updated = { ...persona, additionalReferenceImages: extras };
    }
    setPersona(updated);
    if (onChange) onChange(updated);
  };

  const allImages = [
    ...(persona.referenceImage ? [persona.referenceImage] : []),
    ...(persona.additionalReferenceImages || [])
  ];

  return (
    <div className="flex-1 bg-[#0B0F17] text-white pt-6 md:pt-10 px-4 md:px-6 pb-32 font-sans selection:bg-[#00D4FF]/30 select-none animate-in fade-in duration-500 overflow-x-hidden">
      <div className="max-w-[1360px] mx-auto flex flex-col lg:flex-row items-start gap-6 relative">
        
        {/* LEFT COLUMN */}
        <div className="flex-1 w-full lg:max-w-[calc(100%-436px)] space-y-5">
          
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mt-2 md:mt-4 mb-1">
            <div>
              <p className="text-[10px] font-extrabold text-[#00D4FF] tracking-[0.2em] uppercase mb-1 drop-shadow-[0_0_8px_rgba(0,212,255,0.4)]">Persona Builder</p>
              <h1 className="text-[32px] font-black tracking-tight text-white mb-1 leading-none flex items-center gap-2">
                Create your persona <Sparkles size={26} className="text-[#00D4FF]" />
              </h1>
              <p className="text-sm font-medium text-[#94A3B8]">Save a character you can use across photos, videos, voiceovers, and posts.</p>
            </div>
            <div className="flex justify-end mt-2 md:mt-0">
              <ProModeToggle isPro={isPro} onToggle={togglePro} />
            </div>
          </div>

          {/* Progress Bar */}
          <div className="flex items-center justify-between mt-2 mb-4 relative px-4 py-2 border border-[#334155]/40 bg-[#0F172A]/30 backdrop-blur-xl rounded-2xl">
            <div className="absolute top-7 left-8 right-8 h-[1px] bg-[#334155]/60 -z-10" />
            {[
              { num: 1, label: 'Type' },
              { num: 2, label: 'References' },
              { num: 3, label: 'Identity' },
              { num: 4, label: 'Identity Sheet' },
              { num: 5, label: 'Save' }
            ].map((step, i) => (
              <div key={i} className="flex flex-col items-center gap-1 relative z-10">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border transition-all duration-300 ${step.num === 1 ? 'bg-[#00D4FF]/10 border-[#00D4FF] text-[#00D4FF] shadow-[0_0_12px_rgba(0,212,255,0.2)]' : 'bg-[#0B0F17] border-[#334155]/60 text-[#64748B]'}`}>
                  {step.num}
                </div>
                <span className={`text-[9px] font-extrabold tracking-wider uppercase transition-all duration-300 ${step.num === 1 ? 'text-[#00D4FF]' : 'text-[#64748B]'}`}>{step.label}</span>
              </div>
            ))}
          </div>

          {/* Identity Details Form */}
          <div className="bg-[#0F172A]/35 border border-[#334155]/40 backdrop-blur-xl rounded-2xl p-4 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-[#B99655]/2 via-transparent to-transparent opacity-25" />
            <h3 className="flex items-center gap-2 text-[13px] font-black text-white mb-3.5 relative z-10">
              <UserIcon className="text-[#00D4FF]" size={16} /> Identity Details
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-3.5 relative z-10">
              <div>
                <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Persona Name</label>
                <input type="text" value={persona.name} onChange={e => updateField('name', e.target.value)} className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md" placeholder="e.g. Isabella Laurent" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Age Range</label>
                <select className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white font-semibold outline-none appearance-none transition-all cursor-pointer shadow-md">
                  <option>18-24</option>
                  <option selected>25-35</option>
                  <option>36-45</option>
                  <option>46+</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Content Niche</label>
                <input type="text" value={persona.niche} onChange={e => updateField('niche', e.target.value)} className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md" placeholder="e.g. Luxury Lifestyle" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Style / Vibe</label>
                <input type="text" value={persona.visualStyle} onChange={e => updateField('visualStyle', e.target.value)} className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md" placeholder="e.g. Sophisticated & Modern" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Persona Bio</label>
                <textarea 
                  value={persona.bio || ''} 
                  onChange={e => updateField('bio', e.target.value)} 
                  className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md resize-none h-20" 
                  placeholder="Describe your persona's personality, backstory, and influence..."
                />
              </div>
              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Brand Personality</label>
                  <input type="text" value={(persona.personalityTraits || []).join(', ')} onChange={e => updateField('personalityTraits', e.target.value.split(',').map(s => s.trim()))} className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md" placeholder="e.g. Elite, Exclusive, High-status" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Tone Traits</label>
                  <div className="flex flex-wrap gap-1.5 bg-[#111827]/50 border border-[#334155]/60 rounded-xl p-2 min-h-[42px] items-center shadow-md">
                    {(persona.tone || '').split(',').map(s => s.trim()).filter(Boolean).map((t, i) => (
                      <span key={i} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#00F5C2]/15 border border-[#00F5C2]/30 text-[#00F5C2] drop-shadow-[0_0_6px_rgba(0,245,194,0.15)] animate-in fade-in duration-300">
                        {t} <button onClick={() => handleToneRemove(t)} className="hover:text-rose-400 transition-colors"><X size={10} /></button>
                      </span>
                    ))}
                    <button onClick={handleToneAdd} className="w-6 h-6 rounded-full bg-[#111827] border border-[#334155] flex items-center justify-center text-[#94A3B8] hover:text-white hover:border-[#00D4FF] hover:bg-[#00D4FF]/10 transition-all duration-300">
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Persona Reference Photos Upload */}
          <div className="bg-[#0F172A]/50 border border-[#334155]/50 backdrop-blur-xl rounded-2xl p-5 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-[#00D4FF]/5 via-transparent to-transparent opacity-50" />
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 relative z-10">
              <h3 className="flex items-center gap-2 text-[14px] font-black text-white">
                <ImageIcon className="text-[#00D4FF]" size={16} /> Persona Reference Photos
              </h3>
              <div className="flex items-center gap-2 text-[#94A3B8] text-[10px] font-bold bg-[#111827]/60 px-2.5 py-1 rounded-lg border border-[#334155]/40 select-none">
                <span className={allImages.length > 0 ? 'text-[#00F5C2]' : 'text-amber-400'}>
                  {allImages.length > 0 ? `✓ ${allImages.length} Photo(s) Attached` : 'Upload 1-5 Face Photos'}
                </span>
              </div>
            </div>

            <p className="text-[10px] text-[#94A3B8] font-medium mb-3.5 relative z-10">
              Upload clear front-facing photos or selfies of your AI influencer. These photos are used to lock in face consistency across all generated images, videos, and identity sheets.
            </p>

            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />

            {/* Display Attached Photos Thumbnails if present */}
            {allImages.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 mb-3.5 relative z-10">
                {allImages.map((imgUrl, idx) => (
                  <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-[#334155] group/thumb">
                    <img src={imgUrl} className="w-full h-full object-cover" alt="" />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeReferenceImage(idx);
                      }}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 hover:bg-rose-600 text-white flex items-center justify-center transition-all opacity-0 group-hover/thumb:opacity-100 cursor-pointer"
                      title="Remove photo"
                    >
                      <X size={12} />
                    </button>
                    {idx === 0 && (
                      <div className="absolute bottom-0 inset-x-0 bg-black/80 text-[7px] font-bold text-[#00F5C2] text-center py-0.5 uppercase tracking-tighter">
                        Primary Face
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#334155]/70 hover:border-[#00D4FF]/60 bg-[#0B0F17]/50 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 group relative z-10 hover:bg-[#111827]/50 min-h-[96px]"
            >
              <div className="w-10 h-10 rounded-xl bg-[#00D4FF]/10 border border-[#00D4FF]/20 flex items-center justify-center text-[#00D4FF] mb-2 group-hover:scale-110 transition-transform">
                <Upload size={20} />
              </div>
              <p className="text-xs text-white font-extrabold mb-0.5">Click or drag & drop reference photos here</p>
              <p className="text-[9px] text-[#64748B] font-bold">Supports JPG, PNG, WEBP (Upload 1 or more face photos)</p>
            </div>
          </div>

          {/* Advanced Brand Settings (Pro Mode Only) */}
          {isPro && (
            <div className="bg-[#0F172A]/35 border border-[#334155]/40 backdrop-blur-xl rounded-2xl p-4 shadow-xl relative overflow-hidden group animate-in fade-in duration-300">
              <div className="absolute inset-0 bg-gradient-to-br from-[#D9B667]/2 via-transparent to-transparent opacity-25" />
              <h3 className="flex items-center gap-2 text-[13px] font-black text-white mb-3.5 relative z-10">
                <Sliders className="text-purple-400" size={16} /> Advanced Brand Settings
              </h3>
              <div className="space-y-3.5 relative z-10">
                <div>
                  <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Brand Voice Rules</label>
                  <textarea 
                    value={persona.brandVoiceRules || ''} 
                    onChange={e => updateField('brandVoiceRules', e.target.value)} 
                    className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md resize-none h-16" 
                    placeholder="e.g. Always use a friendly greeting, never talk about competition, write short sentences..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Content Goals</label>
                  <textarea 
                    value={persona.contentGoals || ''} 
                    onChange={e => updateField('contentGoals', e.target.value)} 
                    className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md resize-none h-16" 
                    placeholder="e.g. Inform developers about new tool launches, convert readers to newsletter subscribers..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#CBD5E1] uppercase tracking-[0.15em] mb-1.5">Persona Notes</label>
                  <textarea 
                    value={persona.personaNotes || ''} 
                    onChange={e => updateField('personaNotes', e.target.value)} 
                    className="w-full bg-[#111827]/80 border border-[#334155] focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#64748B] font-semibold outline-none transition-all shadow-md resize-none h-16" 
                    placeholder="Any private details or instructions for this persona..."
                  />
                </div>
              </div>
            </div>
          )}

          {/* Persona Type Card */}
          <div className="bg-[#0F172A]/50 border border-[#334155]/50 backdrop-blur-xl rounded-2xl p-5 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-[#00D4FF]/3 via-transparent to-transparent opacity-40" />
            <h3 className="flex items-center gap-2 text-[14px] font-black text-white mb-3 relative z-10">
              <UserIcon className="text-[#00D4FF]" size={16} /> Choose Persona Type
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2 relative z-10">
              {PERSONA_TYPES.map(type => (
                <button
                  key={type.id}
                  onClick={() => {
                    setSelectedType(type.id);
                    updateField('niche', type.label.replace('\n', ' '));
                  }}
                  className={`relative flex flex-col items-center justify-center text-center p-2 rounded-xl border transition-all duration-300 shrink-0 select-none cursor-pointer ${
                    selectedType === type.id 
                    ? 'bg-[#00D4FF]/10 border-[#00D4FF] shadow-md text-white' 
                    : 'bg-[#111827]/60 border-[#334155]/60 text-[#94A3B8] hover:border-[#00D4FF]/40 hover:text-[#CBD5E1]'
                  }`}
                >
                  <type.icon size={20} strokeWidth={1.5} className={`mb-1.5 ${selectedType === type.id ? 'text-[#00D4FF] drop-shadow-[0_0_8px_#00D4FF]' : 'text-[#64748B]'}`} />
                  <span className="text-[9px] font-extrabold leading-tight whitespace-pre-line tracking-tight">{type.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Voice Cloning / Reference Audio Section */}
          <div className="bg-[#0F172A]/50 border border-[#334155]/50 backdrop-blur-xl rounded-2xl p-4 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 via-transparent to-transparent opacity-40" />
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 relative z-10">
              <h3 className="flex items-center gap-2 text-[14px] font-black text-white">
                <Volume2 className="text-violet-400" size={16} /> Persona Voice Clone & Audio
              </h3>
              <div className="flex items-center gap-2 text-[#94A3B8] text-[10px] font-bold bg-[#111827]/60 px-2 py-0.5 rounded-lg border border-[#334155]/40 select-none">
                <span className={persona.voiceSampleUrl ? 'text-[#00F5C2]' : 'text-amber-400'}>
                  {persona.voiceEngine === 'grok-tts' ? 'Grok · ' + persona.voiceName : persona.voiceSampleUrl ? '✓ Voice Sample Attached' : 'Optional (Default: Nova)'}
                </span>
              </div>
            </div>

            <p className="text-[10px] text-[#94A3B8] font-medium mb-3 relative z-10">
              Upload a 5+ second speaking sample (audio or video clip) to clone this persona's exact voice for calls, voiceovers, and videos.
            </p>

            <details className="relative z-10 mb-3 rounded-lg border border-white/10 p-3 text-sm">
              <summary className="cursor-pointer">Clone with Grok</summary>
              <GrokClonePanel key={persona.id} defaultName={persona.name} selected={persona.voiceEngine === 'grok-tts' ? persona.voiceId : undefined}
                onReady={voice=>{
                  const updated = {...persona,voiceId:voice.id,voiceName:voice.name,voiceEngine:'grok-tts',voiceSampleUrl:'',audioSamples:[]};
                  setPersona(updated);
                  onChange?.(updated);
                }}/>
            </details>
            <input
              type="file"
              ref={voiceInputRef}
              accept="audio/*,video/*"
              onChange={handleVoiceUpload}
              className="hidden"
            />

            <div
              onClick={() => voiceInputRef.current?.click()}
              className="border-2 border-dashed border-[#334155]/60 hover:border-violet-400/50 bg-[#0B0F17]/40 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 group relative z-10 hover:bg-[#111827]/40 min-h-[84px]"
            >
              {persona.voiceSampleUrl ? (
                <div className="flex items-center justify-between w-full px-3 py-1">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center text-violet-300">
                      <Mic size={18} />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-bold text-white">Cloned Voice Reference Attached</p>
                      <p className="text-[9px] text-[#00F5C2] font-semibold">Engine: Wavespeed OmniVoice</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateField('voiceSampleUrl', undefined);
                      updateField('voiceEngine', undefined);
                    }}
                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-xs font-bold transition-all"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="w-8 h-8 rounded-xl bg-[#111827] border border-[#334155]/60 flex items-center justify-center mb-1 group-hover:scale-105 group-hover:border-violet-400/50 transition-all">
                    <Mic size={15} className="text-violet-400" />
                  </div>
                  <p className="text-xs text-white font-extrabold mb-0.5">Upload audio or video clip to clone voice</p>
                  <p className="text-[9px] text-[#64748B] font-bold">MP3, WAV, MP4, MOV (min 5s clip)</p>
                </>
              )}
            </div>
          </div>


        </div>

        {/* RIGHT COLUMN */}
        <div className="w-full lg:w-[412px] shrink-0 space-y-4 lg:sticky lg:top-4 h-auto">
          
          {/* Live Persona Preview Hero */}
          <div className="relative rounded-2xl overflow-hidden border border-[#334155]/50 bg-gradient-to-tr from-[#050811] via-[#0B132B] to-[#121F3D] shadow-2xl h-[300px] group transition-all duration-300 hover:border-[#00D4FF]/30">
            {/* Soft inner glow / aurora blur */}
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#00D4FF]/10 rounded-full blur-[80px] pointer-events-none" />
            <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#00F5C2]/5 rounded-full blur-[80px] pointer-events-none" />

            <div className="absolute top-4 left-4 flex items-center gap-1.5 z-20 select-none">
              <Sparkles size={13} className="text-[#00D4FF] animate-pulse" />
              <span className="text-[10px] font-extrabold text-white tracking-wider uppercase drop-shadow">Studio Preview</span>
            </div>
            
            <div className="absolute top-4 right-4 px-2 py-0.5 bg-black/40 backdrop-blur-md rounded-full border border-white/10 flex items-center gap-1.5 z-20 select-none">
              <div className="w-1 h-1 rounded-full bg-[#00F5C2] shadow-[0_0_6px_#00F5C2]" />
              <span className="text-[8px] font-black text-white uppercase tracking-wider">Active</span>
            </div>

            <img 
              src={persona.referenceImage || "/sample_persona_portrait.jpg"} 
              alt="Preview" 
              className="absolute right-0 top-0 bottom-0 h-full w-[58%] object-cover object-center transition-transform duration-700 group-hover:scale-105" 
            />

            <div className="absolute inset-0 p-4 flex flex-col justify-end w-[65%] z-10 bg-gradient-to-r from-[#050811] via-[#0B132B]/95 to-transparent select-none">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-[22px] font-black text-white tracking-tight leading-none uppercase">{persona.name || 'Aria Vance'}</h2>
              </div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] mb-1.5 text-[#00D4FF]">{persona.niche || 'Luxury Lifestyle Influencer'}</p>
              
              <p className="text-[10px] text-[#94A3B8] font-medium leading-relaxed mb-3 max-w-[200px] line-clamp-2">
                {persona.bio || 'Elite, sophisticated, and influential. Embodies success, refinement, and aspirational living.'}
              </p>
              
              <div className="flex flex-wrap gap-1 max-w-[200px] mb-3">
                {(persona.tone || 'Luxury, Confident, Elegant').split(',').map((t, i) => (
                  <span key={i} className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-[#111827]/70 border border-[#334155]/60 text-[#CBD5E1] backdrop-blur-md tracking-tight hover:border-[#00D4FF]/40 hover:text-white transition-colors duration-200">
                    {t.trim()}
                  </span>
                ))}
              </div>

              {/* Advanced Readiness / Consistency Stats Row */}
              <div className="border-t border-[#334155]/40 pt-2 flex items-center gap-3 select-none">
                <div className="flex flex-col">
                  <span className="text-[7px] font-extrabold uppercase text-[#64748B] tracking-wider leading-none">Consistency</span>
                  <span className="text-[11px] font-black text-[#00F5C2] leading-tight">92%</span>
                </div>
                <div className="h-4 w-[1px] bg-[#334155]/40" />
                <div className="flex flex-col">
                  <span className="text-[7px] font-extrabold uppercase text-[#64748B] tracking-wider leading-none">References</span>
                  <span className="text-[11px] font-black text-white leading-tight">{allImages.length}</span>
                </div>
                <div className="h-4 w-[1px] bg-[#334155]/40" />
                <div className="flex flex-col">
                  <span className="text-[7px] font-extrabold uppercase text-[#64748B] tracking-wider leading-none">Ready For</span>
                  <span className="text-[8px] font-extrabold text-[#00D4FF] leading-tight">IMG, VID, VOICE</span>
                </div>
              </div>
            </div>
          </div>

          {/* Identity Sheet Preview */}
          <div className="bg-[#0F172A]/50 border border-[#334155]/50 backdrop-blur-xl rounded-2xl p-4 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-[#00D4FF]/3 via-transparent to-transparent opacity-30" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3 gap-2 relative z-10">
              <h3 className="flex items-center gap-1.5 text-[13px] font-black text-white uppercase tracking-wider">
                <Camera className="text-[#00D4FF]" size={14} /> Identity Sheet
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={generateAngles}
                  disabled={isGeneratingAngles}
                  className="flex flex-col items-center px-2.5 py-1 bg-gradient-to-r from-[#00F5C2] to-[#00D4FF] rounded-xl text-[#0B0F17] transition-all duration-300 shadow hover:scale-[1.02] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed border border-transparent"
                >
                <span className="text-[9px] font-black uppercase tracking-wider leading-tight">{isGeneratingAngles ? `Generating ${generatedCount}/9...` : 'Generate Identity Sheet'}</span>
                  {!isGeneratingAngles && <span className="text-[7px] font-extrabold opacity-80 leading-none mt-0.5 tracking-tight">Model: Nano Banana</span>}
                </button>
                <div className="flex items-center gap-1 bg-[#0B0F17]/70 border border-[#334155]/60 px-2 py-0.5 rounded-full shadow">
                  <span className="text-[9px] font-extrabold text-[#94A3B8]">{Object.keys(realAngles).length} / 9</span>
                  <Check size={10} className="text-[#00F5C2]" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 relative z-10">
              {identitySheetPlaceholders.map((angle, idx) => {
                const displayLabel = angle.label;

                const getFallbackImage = (label: string) => {
                  const base = persona.referenceImage || "/sample_persona_portrait.jpg";
                  
                  // If default sample persona, use the high-quality pre-rendered demo assets directly
                  const isDefaultIsabella = base === "/sample_persona_portrait.jpg" || base.includes("sample_persona");
                  if (isDefaultIsabella) {
                    const placeholder = identitySheetPlaceholders.find(p => p.label === label);
                    if (placeholder?.img) return placeholder.img;
                  }

                  if (!base.includes('images.unsplash.com')) return base;
                  const baseNoParams = base.split('?')[0];
                  if (label === "Front Portrait") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80`;
                  if (label === "Three-Quarter Left") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.48&fp-y=0.38&fp-z=1.3`;
                  if (label === "Three-Quarter Right") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.52&fp-y=0.38&fp-z=1.3`;
                  if (label === "Profile Left") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.45&fp-y=0.38&fp-z=1.4`;
                  if (label === "Profile Right") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.55&fp-y=0.38&fp-z=1.4`;
                  if (label === "Eye Level") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.5&fp-y=0.4&fp-z=1.2`;
                  if (label === "Over-the-Shoulder") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.5&fp-y=0.48&fp-z=1`;
                  if (label === "High Angle") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.5&fp-y=0.35&fp-z=1.3`;
                  if (label === "Low Angle") return `${baseNoParams}?auto=format&fit=crop&w=800&q=80&crop=focalpoint&fp-x=0.5&fp-y=0.45&fp-z=1.3`;
                  return base;
                };

                const isCurrentlyGenerating = generatingLabels.has(angle.label);
                const hasGenerated = !!realAngles[angle.label];

                return (
                  <div key={idx} className="relative rounded-lg overflow-hidden aspect-[4/5] border border-[#334155]/60 bg-[#111827] group cursor-pointer shadow hover:border-[#00D4FF]/40 transition-all duration-300">
                    {isCurrentlyGenerating && !hasGenerated ? (
                      /* Skeleton loading tile */
                      <div className="identity-skeleton w-full h-full relative flex flex-col items-center justify-center gap-2">
                        <div className="w-10 h-10 rounded-full bg-[#00D4FF]/10 border border-[#00D4FF]/20 flex items-center justify-center">
                          <Loader2 size={18} className="animate-spin text-[#00D4FF]/60" />
                        </div>
                        <span className="text-[8px] font-bold text-[#94A3B8]/60 uppercase tracking-wider">Generating...</span>
                      </div>
                    ) : (
                      <img src={realAngles[angle.label] || getFallbackImage(displayLabel)} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt="" />
                    )}
                    <div className="absolute bottom-1 left-1 bg-black/75 backdrop-blur-md border border-white/10 px-1.5 py-0.5 rounded text-[7px] font-black text-white tracking-wide z-10 uppercase shadow select-none max-w-[calc(100%-8px)] truncate">{displayLabel}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* What you'll unlock */}
          <div className="bg-[#0F172A]/50 border border-[#334155]/50 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-[#B99655]/5 via-transparent to-transparent opacity-30" />
            <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-white mb-3 uppercase tracking-wider relative z-10">
              <Sparkles className="text-[#00D4FF]" size={15} /> What you'll unlock
            </h3>
            
            <div className="grid grid-cols-5 gap-1.5 relative z-10">
              {[
                { title: 'Images', desc: 'Visuals', icon: ImageIcon },
                { title: 'Videos', desc: 'Cinematic', icon: Video },
                { title: 'Talking Avatar', desc: 'Persona', icon: Mic },
                { title: 'Voice', desc: 'Custom AI', icon: Volume2 },
                { title: 'Content Assistant', desc: 'Ideas & cap', icon: MessageSquare }
              ].map((item, idx) => (
                <div key={idx} className="bg-[#111827]/80 border border-[#334155] rounded-xl p-2.5 flex flex-col items-center justify-center text-center hover:border-[#00D4FF]/40 hover:bg-[#111827]/95 transition-all duration-300 shadow-md">
                  <item.icon size={16} className="text-[#00D4FF] mb-1 drop-shadow-[0_0_6px_rgba(0,212,255,0.4)]" />
                  <span className="text-[10px] font-bold text-white mb-0.5 tracking-tight">{item.title}</span>
                  <span className="text-[8px] text-[#94A3B8] font-semibold leading-tight">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Bottom Action Bar rendered via Portal directly into document.body */}
      {mounted && createPortal(
        <div className="fixed bottom-0 left-0 md:left-64 right-0 z-[999] bg-[#0B0F17]/90 backdrop-blur-3xl border-t border-[#334155]/40 py-2.5 px-6 shadow-2xl select-none transition-all duration-300">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <button onClick={onCancel} className="flex items-center gap-1.5 text-[#94A3B8] hover:text-white font-bold text-xs transition-colors uppercase tracking-wider cursor-pointer">
              <ChevronLeft size={14} /> Cancel
            </button>
            
            <div className="flex items-center gap-3.5">
              <span className="hidden md:inline text-[10px] font-bold text-[#94A3B8] text-right select-none opacity-90 leading-tight">
                Next step: create a consistent<br/>identity sheet from your references.
              </span>
              <div className="flex items-center gap-2.5">
                <button onClick={() => onSave(persona)} className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#334155]/60 text-white hover:bg-[#1F2937]/80 hover:border-[#94A3B8]/40 transition-all duration-300 text-xs font-black uppercase tracking-wider shadow bg-[#0B0F17]/40 cursor-pointer">
                  <Save size={13} /> Save Draft
                </button>
                <button onClick={() => onSave(persona)} className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-[#00F5C2] via-[#00D4FF] to-[#B99655] text-[#0B0F17] font-black uppercase tracking-wider text-xs shadow-[0_0_16px_rgba(0,212,255,0.3)] hover:shadow-[0_0_24px_rgba(0,245,194,0.5)] hover:scale-[1.015] transition-all duration-300 cursor-pointer">
                  Continue to Identity Sheet <ArrowRightIcon className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

const UserIcon = ({ className, size }: { className?: string; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
);

const ArrowRightIcon = ({ className }: { className?: string }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
);
