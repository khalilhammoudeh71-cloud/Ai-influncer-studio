import {checkedImage} from '../services/portraitCheck';
import StudioRouting,{useMode} from '../components/StudioRouting';
import {automatic,routeLabel,candidates} from '../../shared/studioRouting';
import SubjectBrush from "./SubjectBrush";
import {prepareRetake,inpaintActions,inpaintRequest,type InpaintAction} from './photoEdits';
import CompanyModelSelect from './CompanyModelSelect';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Paintbrush,
  Eraser,
  RotateCcw,
  Sparkles,
  Loader2,
  X,
  Upload,
  Download,
  CheckCircle2,
  FolderPlus,
  Sliders,
  Scissors,
  Wand2,
  Glasses,
  Shirt,
  FolderHeart
} from 'lucide-react';
import { Persona } from '../types';
import { editImage } from '../services/imageService';
import { api } from '../services/apiService';
import { cn } from '../utils/cn';
import { AssetPickerModal } from './AssetPickerModal';
import toast from 'react-hot-toast';
import { accountLocalStorage } from '../utils/accountStorage';

interface InpaintStudioProps {
  retake?: boolean;
  persona: Persona;
  onClose: () => void;
  onSaveImage?: (item: any) => void;
}

const RETAKES = [
  {title:'Open eyes',prompt:'Open the closed eyes naturally, matching the gaze, eye color and expression.',icon:Glasses},
  {title:'Fix hands',prompt:'Correct finger anatomy and the grip while preserving the hand position.',icon:Wand2},
  {title:'Relax smile',prompt:'Make the smile relaxed and natural while keeping the same expression and identity.',icon:Paintbrush},
  {title:'Repair detail',prompt:'Restore realistic detail and correct visual artifacts without changing the design.',icon:Shirt},
];
const INPAINT_MODELS = [
  ...[...candidates('image',{adult:false,quality:'balanced'}),...candidates('image',{adult:true,quality:'balanced'})].map(id=>({id,name:routeLabel(id)})),
  { id: 'replit:gpt-image-1', name: 'GPT Image 2 (OpenAI)' },
  { id: 'google:nano-banana-pro', name: 'Nano Banana Pro' },
  { id: 'wavespeed-edit:bytedance/seedream-v5.0-pro/edit', name: 'ByteDance Seedream 5.0 Pro Edit' },
  { id: 'wavespeed-edit:wavespeed-ai/wan-2.7-pro/edit', name: 'Wan 7 Pro Edit' },
  { id: 'wavespeed-edit:wavespeed-ai/qwen-2.0-pro/edit', name: 'Qwen 2 Pro Edit' },
  { id: 'wavespeed-edit:wavespeed-ai/firered-v1.5-image/edit', name: 'FireRed v1.5 Edit (Best for Uncensored Anatomy)' },
  { id: 'wavespeed-edit:wavespeed-ai/seededit-v3.0', name: 'SeedEdit v3.0 (Fast Inpaint)' },
  { id: 'venice:lustify-v8', name: 'Venice Lustify v8 (Uncensored)' },
];

export default function InpaintStudio({ retake=false, persona, onClose, onSaveImage }: InpaintStudioProps) {
  const [sourceImage, setSourceImage] = useState<string | null>(persona.referenceImage || persona.avatar || null);
  const [editError,setEditError]=useState('');
  const [brushSize, setBrushSize] = useState(30);
  const [action,setAction]=useState<InpaintAction>('Remove');
  const selection=useRef<()=>string>(null);
  const [reference,setReference]=useState('');
  const [direction,setDirection]=useState('');
  const [reading,setReading]=useState(false);
  const insert=!retake && action==='Add from image';
  async function readSubject(file:File){
    setReference('');
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024){
      toast.error('Choose a JPG, PNG or WebP up to 12 MB.');
      return;
    }
    setReading(true);
    try{
      const bitmap=await createImageBitmap(file);
      try {
        const canvas=document.createElement('canvas');
        const ratio=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
        canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
        const ctx=canvas.getContext('2d')!;
        ctx.fillStyle='#fff';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        setReference(canvas.toDataURL('image/jpeg',0.92));
      } finally {bitmap.close();}
    }catch{toast.error('Could not read that subject photo. Try another file.');}
    finally{setReading(false);}
  }
  const [prompt, setPrompt] = useState(retake?RETAKES[0].prompt:'');
  const routing=useMode();
  const [manual,setSelectedInpaintModel]=useState('');
  const selectedInpaintModel=manual||automatic('inpaint',routing);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [mode, setMode] = useState<'paint' | 'erase'>('paint');
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize Canvas when Source Image loads
  useEffect(() => {
    if (!sourceImage) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    imageRef.current=null;
    img.onload = () => {
      imageRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.naturalWidth || 1024;
        canvas.height = img.naturalHeight || 1024;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    };
    img.onerror=()=>toast.error('Could not load this photo for editing. Try uploading a copy.');
    img.src = sourceImage;
    return ()=>{img.onload=null;img.onerror=null;};
  }, [sourceImage]);

  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    draw(e,true);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.beginPath();
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>, first=false) => {
    if ((!isDrawing && !first) || isGenerating) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(e);

    ctx.lineWidth = brushSize * canvas.width / canvas.getBoundingClientRect().width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (mode === 'paint') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.75)'; // Pink visible mask overlay
    } else {
      ctx.globalCompositeOperation = 'destination-out';
    }

    if(first){ctx.beginPath();ctx.moveTo(x-0.01,y);}
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const clearMask = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    toast.success('Mask cleared');
  };

  const handleRunInpaint = async () => {
    if (!sourceImage) return toast.error('Please upload or select an image');
    if (isGenerating || reading) return;
    if (retake && !prompt.trim()) return toast.error('Describe the fix first.');

    setIsGenerating(true);
    setEditError(''); setResultImage(null);
    const toastId = toast.loading(retake?'Preparing retake…':'Applying edit…');

    try {
      if(!canvasRef.current || !imageRef.current || imageRef.current.getAttribute("src")!==sourceImage) throw new Error('Wait for the photo to load.');
      const patch=prepareRetake(imageRef.current,canvasRef.current,!retake);
      const request=retake ? {
        model:selectedInpaintModel,reference:undefined,
        prompt:`Retake only the detail near the center. ${prompt} Keep the identical framing, identity, position, scale, colors and lighting. Do not move the camera or zoom.`
      } : inpaintRequest(action,insert?direction:prompt,insert && reference ? selection.current!() : reference,selectedInpaintModel,automatic('inpaint',routing));
      const res=await editImage(patch.input,request.prompt,request.model,request.reference,undefined,'defer');
      setResultImage(await checkedImage(await patch.apply(res.imageUrl),{reference:sourceImage,mode:'review'}));
      setIsSaved(false);
      toast.success(retake?'Retake ready':'Edit ready', { id: toastId });
    } catch (err: any) {
      const detail = err?.message || 'The edit failed.';
      const message = /safety system|content policy|safety filter/i.test(detail)
        ? 'The image provider declined this edit during its safety check. Your original photo and selection are still here.'
        : detail;
      setEditError(message);
      toast.dismiss(toastId);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      setSourceImage(ev.target?.result as string);
      setEditError(''); setResultImage(null);
    };
    reader.readAsDataURL(file);
  };

  const [isSaved, setIsSaved] = useState(false);

  const handleSaveToVault = async () => {
    if (!resultImage) return;
    try {
      const payload = {
        id: `inpaint-${Date.now()}`,
        url: resultImage,
        prompt: retake ? `Selective Retake: ${prompt}` : `Inpaint: ${action} ${insert?direction:action==='Remove'?'':prompt}`,
        timestamp: Date.now(),
        model: retake?'Selective Retake':'Inpaint Studio',
        mediaType: 'image' as const
      };

      let savedToVault=false;
      if (persona?.id && persona.id !== 'none') {
        try {
          await api.images.create(persona.id, payload);
          savedToVault=true;
        } catch (e) {
          console.warn('[InpaintStudio] API save error:', e);
        }
      }

      try {
        const galleryRaw = accountLocalStorage.getItem('ai_influencer_gallery');
        const gallery = galleryRaw ? JSON.parse(galleryRaw) : [];
        gallery.unshift(payload);
        accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify(gallery));
      } catch (e) {
        if(!savedToVault) throw e;
      }

      if (onSaveImage) onSaveImage(payload);
      setIsSaved(true);
      toast.success(savedToVault?'Saved to the vault':'Saved on this device only');
    } catch (err) {
      toast.error('Failed to save to library');
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[99999] bg-[#07070c] backdrop-blur-2xl flex flex-col text-white w-screen h-screen">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImageUpload}
        accept="image/*"
        className="hidden"
      />

      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex flex-wrap gap-2 items-center justify-between bg-black/40">
        <div className="flex items-center gap-3">
          <button aria-label="Close editor" onClick={onClose} className="p-2 rounded-xl hover:bg-white/5 text-white/60 hover:text-white transition-all">
            <X size={20} />
          </button>
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2">
              <Paintbrush size={22} className="text-pink-400 animate-pulse" /> {retake?'Selective Retake':'Inpaint'}
            </h1>
            <p className="text-xs text-white/50">
              {retake?'Brush over one detail, then choose a fix. Everything outside the brush stays unchanged.':'Brush over the area to edit. Everything outside the brush stays unchanged.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button disabled={isGenerating} className="text-xs underline p-2" onClick={()=>{setSourceImage(retake?'/toolkit/retake0.jpg':'/demo/inpaint_before.jpg');setEditError(''); setResultImage(null);clearMask();}}>Try sample</button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => setIsPickerOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 flex items-center gap-2 transition shadow-lg"
          >
            <FolderHeart size={14} /> Choose from Asset Library
          </button>
          <button
            disabled={isGenerating} onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-2 transition-colors"
          >
            <Upload size={14} /> Upload Custom Photo
          </button>
        </div>
      </div>

      {!retake && <div role="group" aria-label="Inpaint action" className="grid grid-cols-3 gap-1 p-2 max-w-xl w-full mx-auto bg-black/30 rounded-xl">
        {inpaintActions.map(item=><button key={item} type="button" disabled={isGenerating||reading}
          aria-pressed={item===action} onClick={()=>{if(action!==item){setAction(item);setEditError(''); setResultImage(null);}}}
          className={cn('text-sm font-semibold rounded-lg px-1 py-3',item===action?'bg-[#e7c477] text-black':'text-white/80 hover:bg-white/10')}>{item}</button>)}
      </div>}
      {/* Main Content */}
      <div className="flex-1 flex flex-col min-[850px]:flex-row overflow-y-auto min-[850px]:overflow-hidden">
        {/* Left Column: Canvas Mask Editor */}
        <div className="shrink-0 min-[850px]:flex-1 min-w-0 flex flex-col items-center p-4 bg-[#050508] relative min-[850px]:overflow-y-auto">
          {sourceImage ? (
            <div className="relative shrink-0 max-w-full max-h-[65vh] flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl border border-white/10 select-none">
              {/* Underlying Image */}
              <img
                src={sourceImage}
                alt="Source to inpaint"
                className="max-h-[50vh] max-w-full w-auto object-contain pointer-events-none"
              />

              {/* Painting Overlay Canvas */}
              <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onMouseMove={draw}
                onTouchStart={startDrawing}
                onTouchEnd={stopDrawing}
                onTouchMove={draw}
                className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          ) : (
            <div className="text-center space-y-4">
              <Paintbrush size={48} className="text-white/20 mx-auto" />
              <p className="text-sm font-medium text-white/40">Upload or select an image to start brush inpainting</p>
            </div>
          )}

          {/* Brush Controls Bar */}
          {sourceImage && (
            <div className="mt-4 shrink-0 flex flex-wrap items-center justify-center gap-3 bg-black/60 backdrop-blur-xl border border-white/10 p-2.5 rounded-2xl">
              <button
                onClick={() => setMode('paint')}
                className={cn('px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all',
                  mode === 'paint' ? 'bg-pink-500 text-black shadow-md' : 'text-white/60 hover:text-white'
                )}
              >
                <Paintbrush size={14} /> Brush
              </button>

              <button
                onClick={() => setMode('erase')}
                className={cn('px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all',
                  mode === 'erase' ? 'bg-pink-500 text-black shadow-md' : 'text-white/60 hover:text-white'
                )}
              >
                <Eraser size={14} /> Unselect
              </button>

              <div className="h-4 w-px bg-white/10" />

              <div className="flex items-center gap-2 px-2">
                <span className="text-[10px] font-bold text-white/50 uppercase">Size:</span>
                <input
                  type="range"
                  min={10}
                  max={120}
                  value={brushSize}
                  onChange={e => setBrushSize(Number(e.target.value))}
                  className="w-24 accent-pink-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-pink-400 w-6">{brushSize}</span>
              </div>

              <div className="h-4 w-px bg-white/10" />

              <button
                onClick={clearMask}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white/60 hover:text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center gap-1.5"
              >
                <RotateCcw size={13} /> Clear
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Prompt & Presets & Result */}
        <div className="shrink-0 w-full min-[850px]:w-[375px] border-b lg:border-b-0 lg:border-l border-white/10 overflow-y-auto p-6 space-y-6 bg-black/20">
          <StudioRouting compact/>
          {!retake && action==='Remove' && <p className="text-sm text-white/80">Cover the whole object and its shadow. The surrounding background will fill the area.</p>}
          {!retake && <div hidden={!insert} className="space-y-3">
            <label className="block text-sm font-semibold">Subject photo
              <input type="file" disabled={reading||isGenerating} className="mt-2 block w-full text-xs" accept="image/jpeg,image/png,image/webp" onChange={e=>{
                const file=e.target.files?.[0];e.target.value='';if(file)void readSubject(file);
              }}/>
            </label>
            <p className="text-xs text-white/70">JPG, PNG or WebP up to 12 MB. Use a photo you have permission to use. Brush enough space for the whole subject.</p>
            {reference && <div><SubjectBrush key={reference} ref={selection} src={reference} disabled={isGenerating}/>
              <button disabled={isGenerating} onClick={()=>setReference('')} className="text-sm underline">Remove photo</button></div>}
            <p className="text-xs text-white/70">{routeLabel(automatic("inpaint",routing))} receives the marked crop and subject photo when you apply the edit.</p>
          </div>}
          {retake && (
          <div className="space-y-2">
            <label className="text-[10px] font-black text-white/40 uppercase tracking-widest block">
              {retake?'Choose a fix':'Ideas'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {RETAKES.map((preset) => {
                const Icon = preset.icon;
                return (
                  <button
                    key={preset.title}
                    onClick={() => setPrompt(preset.prompt)}
                    className="p-3 rounded-xl border border-white/5 bg-white/[0.02] hover:border-pink-500/30 hover:bg-pink-500/5 text-left transition-all group"
                  >
                    <Icon size={16} className="text-pink-400 mb-1 group-hover:scale-110 transition-transform" />
                    <p className="text-xs font-bold text-white">{preset.title}</p>
                  </button>
                );
              })}
            </div>
          </div>

          )}
          {(retake || action!=='Remove') && (
          <div className="space-y-2">
            <label className="text-[10px] font-black text-white/40 uppercase tracking-widest block">
              {insert?'Placement instructions (optional)':'What should change?'}
            </label>
            <textarea
              aria-label={insert?'Placement instructions':'What should change?'}
              value={insert?direction:prompt}
              onChange={e => (insert?setDirection:setPrompt)(e.target.value)}
              placeholder={insert?'For example, place the bag upright facing left':'Describe what belongs inside the brushed area…'}
              className="w-full bg-[#0c0c12] border border-white/10 rounded-xl p-3 text-xs text-white outline-none resize-none placeholder:text-white/20 h-24 focus:border-pink-500/40"
            />
          </div>

          )}
          {!insert && (
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-white/40 uppercase tracking-widest block">
              Editing model
            </label>
            <CompanyModelSelect
              value={manual||"auto"}
              onChange={e => setSelectedInpaintModel(e.target.value==='auto'?'':e.target.value)}
              className="w-full bg-[#121218] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
            >
              <option value="auto">Auto · {routeLabel(automatic('inpaint',routing))}</option>
              {INPAINT_MODELS.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </CompanyModelSelect>
          </div>

          )}
          <button
            onClick={handleRunInpaint}
            disabled={isGenerating || reading || !sourceImage || (insert && !reference)}
            className={cn(
              'w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-xl',
              isGenerating || reading || !sourceImage || (insert && !reference)
                ? 'bg-white/5 text-white/30 cursor-not-allowed'
                : 'bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 hover:brightness-110 text-black font-black shadow-pink-500/20'
            )}
          >
            {isGenerating ? (
              <><Loader2 size={18} className="animate-spin" /> Inpainting Masked Area...</>
            ) : (
              <><Sparkles size={18} /> {retake?'Retake selection':action==='Remove'?'Remove selection':insert?'Add subject':'Apply edit'}</>
            )}
          </button>

          {editError && <p role="alert" className="text-sm text-red-400 break-words">{editError}</p>}
          {/* Result Showcase */}
          {resultImage && (
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> Result
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-emerald-500/30 bg-black/60 shadow-2xl">
                <img src={resultImage} alt="Inpainted result" className="w-full h-auto object-contain max-h-[300px]" />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleSaveToVault}
                  className={cn(
                    'flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all border',
                    isSaved
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border-pink-500/30'
                  )}
                >
                  {isSaved ? (
                    <>
                      <CheckCircle2 size={14} className="text-emerald-400" /> Saved to Vault
                    </>
                  ) : (
                    <>
                      <FolderPlus size={14} /> Save to Vault
                    </>
                  )}
                </button>
                <a
                  href={resultImage}
                  download={retake?'retake.png':'inpainted_result.png'}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20"
                >
                  <Download size={14} /> Download
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <AssetPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelectAsset={(url) => {
          setSourceImage(url);
          setEditError(''); setResultImage(null);
        }}
        title="Select Image to Inpaint from Asset Library"
        currentPersona={persona}
      />
    </div>,
    document.body
  );
}
