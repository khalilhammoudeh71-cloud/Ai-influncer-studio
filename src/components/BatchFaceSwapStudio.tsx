import {checkedImage} from '../services/portraitCheck';
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeftRight, 
  Upload, 
  X, 
  Loader2, 
  Sparkles, 
  Check, 
  Download, 
  FolderPlus, 
  UserCheck, 
  Layers,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { Persona } from '../types';
import {editImageJob} from '../services/mediaJobService';
import {routeLabel} from '../../shared/studioRouting';
import {bestSwap,swapPlan,useGuidedRetry,maskEditors,type SwapQuality} from './swapQuality';
import {batchReferences} from './batchReferences';
import {batchFaceEdit,batchSheetEdit,guidedBatchEdit} from './photoDirections';
import { faceSwap } from '../services/imageService';
import { api } from '../services/apiService';
import toast from 'react-hot-toast';

interface BatchFaceSwapStudioProps {
  availableEditors?:string[];
  referenceEditor: string;
  loadingReference: boolean;
  personas: Persona[];
  activePersona: Persona;
  onClose: () => void;
}

interface TargetItem {
  id: string;
  originalDataUrl: string;
  swappedDataUrl?: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
  attempts?:number;
  winner?:string;
}

export default function BatchFaceSwapStudio({ personas, activePersona, onClose, referenceEditor, loadingReference, availableEditors=[] }: BatchFaceSwapStudioProps) {
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(activePersona.id || personas[0]?.id || 'empty');
  const [customFaces, setCustomFaces] = useState<string[]>([]);
  const [targetItems, setTargetItems] = useState<TargetItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [faceEnhance, setFaceEnhance] = useState(false);
  const [reading,setReading]=useState(false);
  const [specialist,setSpecialist]=useState(false);
  const [quality,setQuality]=useState<SwapQuality>('economy');
  const [inpaint,setInpaint]=useState(false);
  const maskEditor=maskEditors.find(id=>availableEditors.includes(id));
  const masked=inpaint && !!maskEditor && !specialist;
  const editor=specialist?'':masked?maskEditor!:referenceEditor;
  const [checking,setChecking]=useState(false);
  const busy=useRef(false);
  const locked=reading||isProcessing;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const faceInputRef = useRef<HTMLInputElement>(null);

  const currentPersona = personas.find(p => p.id === selectedPersonaId) || activePersona;
  const references=batchReferences(currentPersona,customFaces);
  const faceSource=references[0];
  const plan=swapPlan(editor,availableEditors,editor?quality:'economy',masked,references.length);

  async function loadFiles(e:React.ChangeEvent<HTMLInputElement>, donor=false) {
    const files=Array.from(e.target.files||[]);
    e.target.value='';
    if(locked||!files.length)return;
    if(donor && files.length>3)return toast.error('Choose up to three photos of the same person.');
    if(!donor && targetItems.length+files.length>20)return toast.error('Choose up to 20 target photos.');
    setReading(true);
    try {
      const urls=await Promise.all(files.map(file=>new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result as string);
        reader.onerror=reader.onabort=()=>reject(Error('Could not read '+file.name));
        reader.readAsDataURL(file);
      })));
      if(donor)setCustomFaces(urls);
      else setTargetItems(prev=>prev.concat(urls.map(originalDataUrl=>({
        id:crypto.randomUUID(),originalDataUrl,status:'pending' as const
      }))));
    }catch(err:any){toast.error(err.message)}finally{setReading(false)}
  }

  const removeItem = (id: string) => {
    setTargetItems(prev => prev.filter(item => item.id !== id));
  };

  // Process all targets in batch
  const processBatch = async () => {
    if (!faceSource) {
      toast.error('Please select a persona or upload a reference face image.');
      return;
    }
    if (!targetItems.length) {
      toast.error('Please upload at least one target photo to swap.');
      return;
    }

    if(busy.current)return;
    busy.current=true;
    setIsProcessing(true);
    try{
      let sheet:string|null|undefined;
      const focused=editor && references.length===1
        ? await (await import('./detectFaceFocus')).prepareDonor(faceSource,true).catch(()=>faceSource)
        : faceSource;
      const distant=focused!==faceSource;
      if(editor && (references.length>1 || distant)){
        try {
          sheet=await (await import('./detectFaceFocus')).donorSheet(references);
        } catch(error){
          toast.error(error instanceof Error?error.message:'Check your reference photos.');
          return;
        }
      }
      let score:((image:string)=>Promise<number>)|undefined;
      if(plan.length>1){
        setChecking(true);
        try{
          score=await (await import('./localLikeness')).localLikeness(distant?[focused]:references);
        }catch{
          toast.error('Local likeness check unavailable. Using one edit per photo.');
        }finally{setChecking(false)}
      }
      let successCount = 0;

      for (let i = 0; i < targetItems.length; i++) {
        setCurrentIndex(i);
        const target = targetItems[i];

        // Mark status as processing
        setTargetItems(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'processing' } : item));

        try {
          const {batchFace,donorSheet}=await import('./detectFaceFocus');
          let scoringCrop:(src:string)=>Promise<string>;
          const {winner:result,attempts,warning}=await bestSwap(plan,quality,async (id,attempt)=>{
            const retry=useGuidedRetry(id,quality,attempt,references.length);
            // Only soften the target when the corresponding donor sheet is ready.
            if(retry && sheet===undefined)sheet=await donorSheet(references).catch(()=>null);
            const guided=id==='google:nano-banana-3' && !!sheet && (references.length>1 || retry);
            const frame=await batchFace(target.originalDataUrl,guided);
            const {input,smallFace,blend,inpaint:makeMask}=frame;
            scoringCrop=frame.scoringCrop;
            if(id && smallFace && sheet===undefined)sheet=await donorSheet(references).catch(()=>null);
            const detail=(smallFace || distant || references.length>1 || guided) ? sheet : null;
            const direction=guided ? guidedBatchEdit : detail ? batchSheetEdit : batchFaceEdit;
            const prompt=masked ? direction+' Inpaint only the transparent face region of image 1. Keep the target mouth opening, expression and gaze.' : direction;
            const swap=id
              ? await editImageJob(undefined,input,prompt,id,detail||faceSource,masked?makeMask():undefined,'1:1',undefined,'face-only','defer')
              : await faceSwap(input,faceSource,faceEnhance,'face','defer');
            return {imageUrl:await blend(swap.imageUrl),model:id};
          },score?async image=>score!(await scoringCrop(image)):undefined);
          if(warning)toast.error(warning);

          const finalPhoto=await checkedImage(result.imageUrl,{reference:references[0]});
          // Update item with result
          setTargetItems(prev => prev.map((item, idx) =>
            idx === i ? { ...item, swappedDataUrl: finalPhoto, attempts, winner:result.model, status: 'done' } : item
          ));

          // Auto-save to visual library
          if (currentPersona && currentPersona.id !== 'empty') {
            await api.images.create(currentPersona.id, {
              id: 'batch-swap-' + Math.random().toString(36).substring(2, 9),
              url: finalPhoto,
              prompt: `Batch Face Swap (${currentPersona.name})`,
              timestamp: Date.now(),
              model: result.model ? routeLabel(result.model) : 'Batch Adult Face Swap',
              mediaType: 'image'
            });
          }

          successCount++;
        } catch (err: any) {
          console.error(`[Batch Face Swap] Error processing item ${i + 1}:`, err);
          setTargetItems(prev => prev.map((item, idx) =>
            idx === i ? { ...item, status: 'error', error: err.message || 'Face swap failed' } : item
          ));
        }
      }

      const summary=`${successCount} of ${targetItems.length} swaps completed.`;
      if(successCount===targetItems.length)toast.success(summary);
      else toast.error(summary+' Check the flagged photos.');
    }finally{busy.current=false;setIsProcessing(false)}
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex flex-col justify-between overflow-hidden text-white font-sans">
      
      {/* Header */}
      <div className="flex-none flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 flex items-center justify-center text-white shadow-lg shadow-pink-500/20">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              Batch Face Swap <Sparkles className="w-4 h-4 text-pink-400 animate-pulse" />
            </h2>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Use one reference across multiple adult portraits</p>
          </div>
        </div>

        <button
          aria-label="Close batch face swap" disabled={locked} onClick={onClose}
          className="w-11 h-11 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-all"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Studio Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
        
        {/* Step 1 & Step 2 Control Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Reference Face Card */}
          <div className="bg-[#0b0c10] border border-white/10 rounded-2xl p-4 space-y-3 shadow-xl">
            <span className="text-[10px] font-black text-pink-400 uppercase tracking-widest block border-b border-white/5 pb-2">
              1. Select Persona Reference Face
            </span>

            {/* Persona Switcher Dropdown */}
            <div className="space-y-1.5">
              <label className="text-[9px] font-black uppercase text-zinc-400 tracking-wider">Persona Profile</label>
              <select
                disabled={locked} value={selectedPersonaId}
                onChange={(e) => {
                  setSelectedPersonaId(e.target.value);
                  setCustomFaces([]);
                }}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-pink-500/30 font-bold cursor-pointer"
              >
                {personas.map(p => (
                  <option key={p.id} value={p.id} className="bg-zinc-900 text-white">
                    {p.name || 'Unnamed Persona'} ({p.niche || 'General'})
                  </option>
                ))}
              </select>
            </div>

            {/* Face Preview & Upload Custom */}
            <div className="flex items-center gap-3 pt-1">
              <div className="w-16 h-16 rounded-xl overflow-hidden border border-white/10 shrink-0 bg-white/5 relative">
                {faceSource ? (
                  <img src={faceSource} alt="Reference Face" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-600">
                    <UserCheck className="w-6 h-6" />
                  </div>
                )}
              </div>
              
              <div className="space-y-1 min-w-0 flex-1">
                <input
                  type="file"
                  ref={faceInputRef} multiple={!!editor}
                  accept="image/*"
                  onChange={e=>void loadFiles(e,true)}
                  className="hidden"
                />
                <button
                  disabled={locked} onClick={() => faceInputRef.current?.click()}
                  className="w-full min-h-11 py-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-black uppercase tracking-wider text-zinc-300 transition-all flex items-center justify-center gap-1"
                >
                  <Upload className="w-3 h-3 text-pink-400" />
                  {customFaces.length ? 'Change Face' : 'Upload Custom Face'}
                </button>
                <p className="text-xs text-zinc-400">{editor?'Choose 1–3 photos of the same adult. Start with a clear portrait, then add a smile or side angle.':'Uses the first reference only.'}</p>
                {editor && references.length>1 && <div className="flex gap-2">{references.slice(1).map((src,i)=><img key={i} src={src} alt={'Additional reference '+(i+1)} className="size-10 rounded object-cover"/>)}</div>}
                {!!customFaces.length && <button disabled={locked} className="min-h-11 text-xs underline" onClick={()=>setCustomFaces([])}>Use persona photos</button>}
              </div>
            </div>
          </div>

          {/* Options & Processing Settings */}
          <div className="bg-[#0b0c10] border border-white/10 rounded-2xl p-4 space-y-3 shadow-xl">
            <span className="text-[10px] font-black text-pink-400 uppercase tracking-widest block border-b border-white/5 pb-2">
              2. Face Swap Options
            </span>

            <div className="space-y-3 pt-1">
              {referenceEditor&&<label className="block text-xs text-white">Face editor
                <select className="mt-2 block min-h-11 w-full rounded-xl bg-zinc-900 p-2" value={specialist?'specialist':masked?'inpaint':'reference'} disabled={locked}
                  onChange={e=>{setQuality('economy');setSpecialist(e.target.value==='specialist');setInpaint(e.target.value==='inpaint')}}>
                  <option value="reference">Likeness · {routeLabel(masked||specialist?referenceEditor:plan[0])}</option>
                  {maskEditor&&<option value="inpaint">Auto inpaint · {routeLabel(maskEditor)}</option>}
                  <option value="specialist">Specialist swap</option>
                </select>
              </label>}
              {loadingReference?<p>Checking editors…</p>:editor?
                <div className="space-y-2 text-xs text-zinc-300">
                  {masked&&<p>Automatically selects the face and fills it using your reference. No brushing needed.</p>}
                  <label className="block">Swap quality
                    <select value={quality} disabled={locked} onChange={e=>setQuality(e.target.value as SwapQuality)}
                      className="mt-2 block min-h-11 w-full rounded-xl bg-zinc-900 p-2">
                      <option value="economy">Economy · one edit</option>
                      <option value="balanced" disabled={swapPlan(editor,availableEditors,'balanced',masked).length<2}>Balanced · retry weak matches once</option>
                      <option value="premium">Premium · best of three</option>
                    </select>
                  </label>
                  {plan.length>1&&<p>Compares faces on this device. First use downloads about 50 MB. If scoring fails, extra edits stop.</p>}
                  {quality==='balanced' && plan.length===2
                    ? <p>{routeLabel(plan[0])} first. {routeLabel(plan[1])} only if the match is weak or the face is misplaced.</p>
                    : <p>{plan.map(routeLabel).join(' → ')}</p>}
                  <p className="text-amber-200">Each edit uses credits, including discarded results. Model prices vary. Up to {plan.length} {plan.length===1?'edit':'edits'} per photo{targetItems.length>1?' · '+plan.length*targetItems.length+' edits total':''}.</p>
                </div>:
                (<label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={locked} checked={faceEnhance}
                  onChange={(e) => setFaceEnhance(e.target.checked)}
                  className="w-4 h-4 rounded border-white/10 text-pink-500 focus:ring-0 bg-white/5 cursor-pointer"
                />
                <div>
                  <span className="text-xs font-bold text-white block">Face Detail Restoration & Enhancement</span>
                  <span className="text-[9px] text-zinc-500 font-bold block">Optional extra smoothing and sharpening. Leave off for natural texture.</span>
                </div>
              </label>)}


              <div className="bg-white/5 p-3 rounded-xl border border-white/5 space-y-1">
                <span className="text-[9px] font-black text-emerald-400 uppercase tracking-wider block">Auto-Save Vault</span>
                <span className="text-[9px] text-zinc-400 font-medium leading-relaxed block">
                  All swapped images will automatically be saved into {currentPersona?.name || 'Persona'}'s private visual library.
                </span>
              </div>
            </div>
          </div>

          {/* Action Trigger Card */}
          <div className="bg-[#0b0c10] border border-white/10 rounded-2xl p-4 flex flex-col justify-between shadow-xl">
            <div>
              <span className="text-[10px] font-black text-pink-400 uppercase tracking-widest block border-b border-white/5 pb-2">
                3. Execute Batch
              </span>
              <p className="text-[10px] text-zinc-400 font-medium leading-relaxed mt-2">
                <span className="text-white font-bold">{targetItems.length} {targetItems.length===1?'photo':'photos'}</span> selected for <span className="text-pink-400 font-bold">{currentPersona?.name || 'Persona'}</span>.
              </p>
            </div>

            <div className="space-y-2 pt-4">
              <button
                onClick={processBatch}
                disabled={locked || loadingReference || !targetItems.length || !faceSource}
                className="w-full min-h-11 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 font-black text-xs uppercase tracking-wider text-white shadow-lg shadow-pink-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-40"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{checking?'Preparing local check…':'Swapping '+(currentIndex+1)+' / '+targetItems.length+'…'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-white" />
                    <span>Run Batch Face-Swap ({targetItems.length} {targetItems.length===1?'Photo':'Photos'})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Upload Target Photosets Box */}
        <div className="bg-[#0b0c10] border border-white/10 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-3">
            <div>
              <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-pink-400" /> Target photos ({targetItems.length})
              </h3>
              <p className="text-[10px] text-zinc-400 font-medium">Choose up to 20 adult portraits. Photos are processed in selection order.</p>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept="image/*"
              onChange={e=>void loadFiles(e)}
              className="hidden"
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={locked}
              className="min-h-11 justify-center shrink-0 px-4 py-2 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/30 text-pink-300 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-40"
            >
              <Upload className="w-4 h-4" />
              Add Target Photos
            </button>
          </div>

          {/* Target Grid */}
          {!targetItems.length ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="h-44 border-2 border-dashed border-white/10 hover:border-pink-500/30 rounded-2xl flex flex-col items-center justify-center text-center p-6 bg-white/[0.01] hover:bg-white/[0.02] cursor-pointer transition-all"
            >
              <ImageIcon className="w-8 h-8 text-zinc-600 mb-2 animate-pulse" />
              <span className="text-xs font-black text-zinc-300 uppercase tracking-widest">No Target Photos Uploaded</span>
              <p className="text-[10px] text-zinc-500 mt-1">Choose target photos to start.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {targetItems.map((item, idx) => (
                <div key={item.id} className="relative bg-white/5 border border-white/10 rounded-2xl overflow-hidden group shadow-lg">
                  <div className="aspect-[3/4] relative">
                    <img 
                      src={item.swappedDataUrl || item.originalDataUrl} 
                      alt={`Target ${idx + 1}`} 
                      className="w-full h-full object-contain"
                    />

                    {/* Status Badge */}
                    <div className="absolute top-2 left-2 z-10">
                      {item.status === 'pending' && (
                        <span className="text-[8px] font-black uppercase tracking-wider text-zinc-400 bg-black/60 backdrop-blur-md border border-white/10 px-2 py-0.5 rounded-md">
                          Pending
                        </span>
                      )}
                      {item.status === 'processing' && (
                        <span className="text-[8px] font-black uppercase tracking-wider text-pink-400 bg-pink-500/20 backdrop-blur-md border border-pink-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <Loader2 className="w-2.5 h-2.5 animate-spin" /> Swapping
                        </span>
                      )}
                      {item.status === 'done' && (
                        <span className="text-[8px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/20 backdrop-blur-md border border-emerald-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Swapped{item.attempts && item.attempts>1 ? ` · ${item.attempts} edits` : null}
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="text-[8px] font-black uppercase tracking-wider text-rose-400 bg-rose-500/20 backdrop-blur-md border border-rose-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <AlertCircle className="w-2.5 h-2.5" /> Error
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <button
                      aria-label={`Remove photo ${idx+1}`} onClick={() => removeItem(item.id)}
                      disabled={locked}
                      className="absolute bottom-1 right-1 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-rose-500 text-white flex items-center justify-center transition-all disabled:opacity-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {item.status==='done' && item.winner && <p className="px-2 pt-2 text-[10px] text-zinc-300">{routeLabel(item.winner)}</p>}
                  {item.status==='error' && <p className="p-2 text-xs text-rose-200 break-words">{item.error}</p>}
                  {/* Item Footer */}
                  <div className="px-2 bg-black/40 flex flex-wrap items-center justify-between text-[10px] min-h-11">
                    <span className="font-mono text-zinc-400 font-bold">Photo #{idx + 1}</span>
                    {item.swappedDataUrl && (
                      <a
                        href={item.swappedDataUrl}
                        download={`swapped_persona_photo_${idx + 1}.png`}
                        className="text-pink-400 hover:text-white font-extrabold uppercase flex items-center gap-0.5 min-h-11 min-w-11"
                      >
                        <Download className="w-3 h-3" /> Save
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
