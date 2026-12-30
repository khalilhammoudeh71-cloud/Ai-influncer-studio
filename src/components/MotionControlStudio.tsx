import { motionSample } from '../../shared/videoReference';
import { resolvePortraitUrl } from '../services/workspaceMediaService';
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Download, Loader2, Upload, Camera, Video, AlertTriangle,
  Link, Check, ChevronRight, Zap, Settings, RotateCcw
} from 'lucide-react';
import { Persona } from '../types';
import { generateMotionControl } from '../services/imageService';
import { processImageFile } from '../utils/imageProcessing';
import { api } from '../services/apiService';
import toast from 'react-hot-toast';

interface MotionControlStudioProps {
  isOpen: boolean;
  onClose: () => void;
  persona?: Persona;
}

export default function MotionControlStudio({ isOpen, onClose, persona }: MotionControlStudioProps) {
  const [refImage, setRefImage] = useState<string | null>(persona?.referenceImage || null);
  const savedClip=motionSample(persona?.identityReferences);
  const [sourceTab, setSourceTab] = useState<'url' | 'upload' | 'persona'>('upload');

  // Custom video states
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const [customVideoBase64, setCustomVideoBase64] = useState<string | null>(null);
  const [customVideoName, setCustomVideoName] = useState<string | null>(null);

  const [motionVersion,setMotionVersion]=useState<'3.0'|'2.6'>('3.0');
  const [selectedModel,setSelectedModel]=useState('');

  // Advanced options
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loopVideo, setLoopVideo] = useState(true);

  // Generation states
  const [isGenerating, setIsGenerating] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refImageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (persona?.referenceImage && !refImage) {
      setRefImage(persona.referenceImage);
    }
  }, [persona]);

  const handleCustomVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if(file.size>2500000)return toast.error('For clips over 2.5 MB, use a direct HTTPS video URL.');
    if (!['video/mp4','video/quicktime'].includes(file.type)) {
      return toast.error('Please upload a valid video file');
    }
    setCustomVideoName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCustomVideoBase64(ev.target?.result as string);
      setCustomVideoUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!refImage) return toast.error('Upload a reference photo first');
    if (sourceTab === 'url' && !customVideoUrl.trim()) {
      return toast.error('Paste a video URL first');
    }
    if (sourceTab === 'upload' && !customVideoBase64) {
      return toast.error('Upload a motion video first');
    }

    setIsGenerating(true);
    setError(null);
    setVideoUrl(null);
    try {
      const result = await generateMotionControl({
        motionVersion,
        ...(sourceTab==='persona' && savedClip ? {motionVideoUrl:await resolvePortraitUrl(savedClip)} : {}),
        refImage,
        ...(sourceTab === 'url' && customVideoUrl ? { motionVideoUrl: customVideoUrl } : {}),
        ...(sourceTab === 'upload' && customVideoBase64 ? { motionVideoBase64: customVideoBase64 } : {}),
      });
      setSelectedModel(result.model);
      setVideoUrl(result.videoUrl);
      toast.success('Motion control video generated!');
    } catch (err: any) {
      setError(err.message || 'Generation failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveToVault = async () => {
    if (!videoUrl || !persona) return;
    try {
      const media = {
        id: `vid-${Date.now()}`,
        url: videoUrl,
        prompt: `Motion Control: ${
          (sourceTab === 'persona' ? 'Saved persona movement' : sourceTab === 'upload' ? customVideoName : customVideoUrl) || 'Custom motion'
        }`,
        timestamp: Date.now(),
        model: selectedModel,
        mediaType: 'video' as const,
      };
      const updatedPersona = { ...persona, visualLibrary: [...(persona.visualLibrary || []), media] };
      await api.updatePersonaInVault(updatedPersona);
      await api.images.create(persona.id, media);
      toast.success('Saved to Visual Library!');
    } catch {
      toast.error('Failed to save to library');
    }
  };

  const handleDownload = () => {
    if (!videoUrl) return;
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = `motion_control_${Date.now()}.mp4`;
    a.target = '_blank';
    a.click();
  };


  const canGenerate = !!refImage && (
    (sourceTab === 'persona' && !!savedClip) ||
    (sourceTab === 'url' && customVideoUrl.trim()) ||
    (sourceTab === 'upload' && !!customVideoBase64)
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 lg:left-16 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/85 backdrop-blur-md" onClick={() => { if (!isGenerating || window.confirm('Your video is still rendering. Closing this window will lose the result. Close anyway?')) onClose(); }} />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="relative w-full max-w-5xl bg-[#0a0f1c] rounded-3xl border border-white/10 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col"
        style={{ height: 'min(90vh, 780px)' }}
      >
        {/* ── Header ── */}
        <div className="px-6 py-4 border-b border-white/8 flex items-center justify-between shrink-0"
          style={{ background: 'linear-gradient(135deg, rgba(185,150,85,0.2) 0%, rgba(231,196,119,0.08) 100%)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-violet-500/40">
              <Video size={20} />
            </div>
            <div>
              <h3 className="font-black text-white text-sm tracking-tight">Motion Control Studio</h3>
              <p className="text-[10px] text-violet-300/70 font-medium">AI Motion Transfer • Kling {motionVersion}</p>
            </div>
            <span className="ml-1 text-[8px] font-black px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 uppercase tracking-widest">
              New
            </span>
          </div>
          <button onClick={() => { if (!isGenerating || window.confirm('Your video is still rendering. Closing this window will lose the result. Close anyway?')) onClose(); }} className="p-2 hover:bg-white/10 rounded-full transition-colors">
            <X size={18} className="text-white/60" />
          </button>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 flex flex-col lg:flex-row" style={{ minHeight: 0, overflow: 'hidden' }}>

          {/* ── Left: Controls ── */}
          <div className="w-full lg:w-[400px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/8 overflow-y-auto custom-scrollbar bg-[#080d18] flex flex-col">
            <div className="flex-1 p-5 space-y-5">

              {/* 1. Reference Photo */}
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-violet-400/80 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-violet-500/20 flex items-center justify-center text-violet-400 text-[8px] font-black border border-violet-500/30">1</span>
                  Reference Photo
                </label>
                {refImage ? (
                  <div className="relative w-full rounded-2xl overflow-hidden border border-violet-500/30 group" style={{ aspectRatio: '16/9' }}>
                    <img src={refImage} alt="Reference" className="w-full h-full object-cover object-top" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
                      {persona?.referenceImage === refImage && (
                        <span className="px-2 py-0.5 bg-violet-500/80 rounded-md text-[8px] font-bold text-white">Persona Photo</span>
                      )}
                      <div className="ml-auto flex gap-1">
                        <button onClick={() => refImageInputRef.current?.click()} className="p-1.5 bg-white/20 hover:bg-white/30 rounded-full text-white transition-colors backdrop-blur-sm">
                          <Camera size={12} />
                        </button>
                        <button onClick={() => setRefImage(null)} className="p-1.5 bg-rose-500/80 hover:bg-rose-500 rounded-full text-white transition-colors">
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => refImageInputRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed border-violet-500/30 flex flex-col items-center justify-center gap-2.5 text-violet-300 hover:text-white hover:border-violet-500/60 hover:bg-violet-500/5 transition-all"
                    style={{ height: 120 }}
                  >
                    <Upload size={22} />
                    <div className="text-center">
                      <p className="text-xs font-bold">Upload Persona Photo</p>
                      <p className="text-[9px] text-[var(--text-muted)] mt-0.5">Full body or half body — clear background preferred</p>
                    </div>
                  </button>
                )}
                <input type="file" ref={refImageInputRef} hidden accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try { setRefImage(await processImageFile(file)); } catch { toast.error('Failed to process image'); }
                    e.target.value = '';
                  }}
                />
              </div>

              {/* 2. Motion Source */}
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-violet-400/80 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-violet-500/20 flex items-center justify-center text-violet-400 text-[8px] font-black border border-violet-500/30">2</span>
                  Motion Source
                </label>

                {/* Source tabs */}
                <div className="flex bg-white/5 rounded-xl p-1 gap-1">
                  {[
                    ...(savedClip?[{id:'persona',label:'Persona clip',icon:Video}]:[]),
                    { id: 'url', label: '🔗 Video URL', icon: Link },
                    { id: 'upload', label: '📂 Upload', icon: Upload },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setSourceTab(tab.id as any)}
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                        sourceTab === tab.id
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {sourceTab==='persona' && savedClip && <div className="space-y-2">
                  <video className="w-full max-h-64 rounded-xl" src={savedClip} muted playsInline controls/>
                  <p className="text-xs">Use the saved movements and expressions from {persona?.name}’s silent reference.</p>
                </div>}
                <AnimatePresence mode="wait">

                  {sourceTab === 'url' && (
                    <motion.div
                      key="url"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="space-y-3"
                    >
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                          <Link size={11} /> Paste a Video URL
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={customVideoUrl}
                            onChange={e => setCustomVideoUrl(e.target.value)}
                            placeholder="https://example.com/movement.mp4"
                            className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] focus:border-violet-500/60 rounded-xl px-3 py-3 text-xs text-white outline-none focus:ring-2 focus:ring-violet-500/30 pr-10 placeholder:text-white/20 transition-all"
                          />
                          {customVideoUrl && (
                            <button
                              onClick={() => setCustomVideoUrl('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded-full"
                            >
                              <X size={11} className="text-white/50" />
                            </button>
                          )}
                        </div>
                        <p className="text-[9px] text-[var(--text-muted)] leading-relaxed">
                          Paste a direct HTTPS video link. Social media pages are unsupported.
                        </p>
                      </div>
                      {customVideoUrl && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20">
                          <Check size={13} className="text-violet-400 shrink-0" />
                          <p className="text-[10px] text-violet-300 font-bold truncate">{customVideoUrl}</p>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {sourceTab === 'upload' && (
                    <motion.div
                      key="upload"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="space-y-3"
                    >
                      {customVideoName ? (
                        <div className="p-4 rounded-2xl bg-violet-500/10 border border-violet-500/30 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center shrink-0">
                            <Video size={16} className="text-violet-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-white truncate">{customVideoName}</p>
                            <p className="text-[9px] text-violet-300/70 mt-0.5">Motion video ready ✓</p>
                          </div>
                          <button
                            onClick={() => { setCustomVideoBase64(null); setCustomVideoName(null); }}
                            className="p-1.5 bg-rose-500/20 hover:bg-rose-500/40 rounded-full text-rose-400 transition-colors shrink-0"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => videoInputRef.current?.click()}
                          className="w-full rounded-2xl border-2 border-dashed border-violet-500/25 flex flex-col items-center justify-center gap-3 text-violet-300 hover:text-white hover:border-violet-500/50 transition-all bg-violet-500/5 hover:bg-violet-500/10"
                          style={{ height: 110 }}
                        >
                          <Upload size={24} />
                          <div className="text-center">
                            <p className="text-xs font-bold">Select Motion Video</p>
                            <p className="text-[9px] text-[var(--text-muted)] mt-0.5">MP4 or MOV · up to 2.5 MB</p>
                          </div>
                        </button>
                      )}
                      <input type="file" ref={videoInputRef} hidden accept="video/mp4,video/quicktime" onChange={handleCustomVideoUpload} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <label className="block space-y-2 text-xs font-bold text-violet-300">
                Motion model
                <select className="block w-full rounded-xl border border-white/15 bg-[var(--bg-elevated)] p-3 text-sm text-white"
                  value={motionVersion} disabled={isGenerating}
                  onChange={event=>setMotionVersion(event.target.value==='3.0'?'3.0':'2.6')}>
                  <option value="3.0">Kling 3.0 · Best for hand gestures</option>
                  <option value="2.6">Kling 2.6 · Lower cost</option>
                </select>
              </label>
              <p className="text-xs text-violet-300">Use a 3–30 second clip with one clearly visible person. Match the framing of the portrait.</p>
              {/* 4. Advanced Options */}
              <div className="space-y-2">
                <button
                  onClick={() => setShowAdvanced(v => !v)}
                  className="flex items-center gap-2 text-[10px] font-bold text-[var(--text-tertiary)] hover:text-white transition-colors w-full"
                >
                  <Settings size={12} />
                  Advanced Options
                  <ChevronRight size={12} className={`ml-auto transition-transform ${showAdvanced ? 'rotate-90' : ''}`} />
                </button>

                <AnimatePresence>
                  {showAdvanced && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                        {/* Loop toggle */}
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-[10px] font-bold text-white">Loop Output</p>
                            <p className="text-[8px] text-[var(--text-muted)]">Repeat the preview during playback</p>
                          </div>
                          <button
                            onClick={() => setLoopVideo(v => !v)}
                            className={`w-9 h-5 rounded-full transition-all border ${
                              loopVideo ? 'bg-violet-600 border-violet-500' : 'bg-white/10 border-white/10'
                            } relative`}
                          >
                            <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${loopVideo ? 'left-4' : 'left-0.5'}`} />
                          </button>
                        </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                  <AlertTriangle size={14} className="shrink-0" />
                  {error}
                </div>
              )}
            </div>

            {/* Generate button — sticky at bottom */}
            <div className="sticky bottom-0 p-4 border-t border-white/8 space-y-2 bg-[#080d18] shrink-0" style={{ backdropFilter: 'blur(12px)' }}>
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !canGenerate}
                className={`w-full py-3.5 rounded-xl font-black text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg ${
                  isGenerating
                    ? 'bg-violet-600/40 text-white/60 pointer-events-none'
                    : canGenerate
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white shadow-violet-500/30 hover:shadow-violet-500/50 hover:-translate-y-0.5'
                    : 'bg-white/5 text-white/25 pointer-events-none shadow-none'
                }`}
              >
                {isGenerating ? (
                  <><Loader2 size={18} className="animate-spin" /> Generating Motion Video...</>
                ) : (
                  <><Zap size={18} /> Generate Motion Video</>
                )}
              </button>
              {!refImage && (
                <p className="text-[9px] text-center text-[var(--text-muted)]">
                  Upload a reference photo to enable generation
                </p>
              )}
            </div>
          </div>

          {/* ── Right: Output Preview ── */}
          <div className="flex-1 bg-[#050911] flex flex-col items-center justify-center p-6 overflow-hidden relative min-h-0">

            {/* Ambient glow */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-violet-500/5 blur-[60px]" />
            </div>

            {/* Generating state */}
            {isGenerating && (
              <div className="flex flex-col items-center gap-5 text-white z-10 w-full max-w-sm">
                {refImage && (
                  <div className="relative">
                    <img
                      src={refImage}
                      alt="Ref avatar"
                      className="w-36 h-36 rounded-2xl object-cover opacity-30 blur-[2px] border border-violet-500/30"
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="relative">
                        <Loader2 size={36} className="animate-spin text-violet-400" />
                        <div className="absolute inset-0 rounded-full border-2 border-violet-400/20 animate-ping" />
                      </div>
                    </div>
                  </div>
                )}
                <p role="status" className="text-sm text-violet-300">Generating your motion clip…</p>
                <p className="text-[9px] text-[var(--text-muted)] uppercase tracking-wider">
                  Keep this window open. Rendering can take several minutes.
                </p>
              </div>
            )}

            {/* Video result */}
            {videoUrl && !isGenerating && (
              <div className="relative max-w-md w-full flex flex-col items-center z-10">
                <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl w-full">
                  <video
                    src={videoUrl}
                    controls
                    autoPlay
                    loop={loopVideo}
                    className="w-full bg-black"
                    style={{ maxHeight: 400 }}
                  />
                  <div className="absolute top-2 right-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/90 text-[8px] font-black text-white uppercase tracking-wider">
                      Generated ✓
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2.5 mt-4 w-full">
                  <button
                    onClick={() => { setVideoUrl(null); setError(null); }}
                    className="px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-bold text-white border border-white/10 flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw size={13} /> Regenerate
                  </button>
                  <button
                    onClick={handleDownload}
                    className="px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-bold text-white border border-white/10 flex items-center gap-1.5 transition-colors"
                  >
                    <Download size={13} /> Download
                  </button>
                  <button
                    onClick={handleSaveToVault}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-xs font-bold text-white flex items-center justify-center gap-1.5 shadow-lg hover:brightness-110 transition-all"
                  >
                    <Camera size={13} /> Save to Vault
                  </button>
                </div>
              </div>
            )}

            {/* Empty state */}
            {!videoUrl && !isGenerating && (
              <div className="flex flex-col items-center gap-5 text-center z-10 max-w-xs">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 border border-violet-500/20 flex items-center justify-center">
                  <Video size={36} className="text-violet-400/60" />
                </div>
                <div>
                  <p className="text-sm font-black text-white/60">Motion Video Output</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                    Upload a reference photo, add a motion clip, then hit Generate
                  </p>
                </div>
                {/* Quick start hints */}
                <div className="flex flex-col gap-1.5 w-full">
                  {[
                    '1. Upload persona photo',
                    '2. Choose a motion clip',
                    '3. Click Generate',
                  ].map((hint, i) => (
                    <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/3 border border-white/6 text-left">
                      <div className="w-4 h-4 rounded-full bg-violet-500/20 flex items-center justify-center text-violet-400 text-[8px] font-black border border-violet-500/30 shrink-0">
                        {i + 1}
                      </div>
                      <p className="text-[10px] text-[var(--text-secondary)] font-medium">{hint}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
