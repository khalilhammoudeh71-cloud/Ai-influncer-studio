import React,{useEffect,useRef,useState} from 'react';
import CarouselPhotoPicker from './CarouselPhotoPicker';
import {processImageFile} from '../utils/imageProcessing';
export default function CarouselImageDialog({personaPhotos,libraryPhotos,value,format,onChoose,onUploadReferences,onClose,purpose='slide',referenceGroups,uploadGroup,loading=false,libraryError}:{purpose?:'slide'|'reference';personaPhotos:string[];libraryPhotos:string[];value?:string;format:'instagram'|'tiktok';onChoose:(image:string|undefined)=>void;onUploadReferences?:(photos:{url:string;name:string}[])=>void|Promise<void>;onClose:()=>void;referenceGroups?:{id:string;name:string;photos:string[]}[];uploadGroup?:string;loading?:boolean;libraryError?:string}) {
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null);
 const [group,setGroup]=useState('all');
 const [source,setSource]=useState<'persona'|'library'|'device'>('persona'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal();return()=>dialog.current?.close()},[]);
 const referencePhotos=referenceGroups
   ? [...new Set(referenceGroups.filter(p=>group==='all'||p.id===group).flatMap(p=>p.photos))]
   : [...new Set([...personaPhotos,...libraryPhotos])];
 return <dialog aria-labelledby="carousel-photo-dialog-title" ref={dialog} onCancel={event=>{if(busy)event.preventDefault();else onClose();}} onClose={onClose} className="m-auto w-[min(600px,94vw)] max-h-[85vh] overflow-y-auto rounded-2xl border border-white/20 bg-[#1b1b1e] p-5 text-white backdrop:bg-black/70"><div className="flex items-center justify-between gap-3"><h3 id="carousel-photo-dialog-title" className="text-lg font-semibold">{purpose==='reference'?'Add reference images':'Choose a photo'}</h3><button type="button" onClick={onClose} disabled={busy} className="px-3 py-2 text-sm">Close</button></div><p className="text-xs text-slate-400 my-3">{purpose==='reference'?'Choose a saved image or upload multiple photos from your device.':'This photo will appear on your selected slide. To make a different photo from a reference, use Generate.'}</p><div className="flex gap-2 mb-4">{(purpose==='reference'?(['persona','device'] as const):(['persona','library','device'] as const)).map(s=><button type="button" aria-pressed={source===s} key={s} disabled={busy} onClick={()=>setSource(s)} className={`flex-1 rounded-lg py-3 text-xs border ${source===s?'border-[#E7C477] text-[#E7C477]':'border-white/15'}`}>{s==='persona'?(purpose==='reference'?'Image library':'Persona images'):s==='library'?'Library':(purpose==='reference'?'Upload from device':'This device')}</button>)}</div>
 {purpose==='reference'&&source==='persona'&&referenceGroups&&<label className="mb-3 block text-xs text-slate-300">Persona<select className="mt-1 block w-full rounded-lg border border-white/15 bg-[#252529] px-3 py-2 text-white" value={group} onChange={event=>setGroup(event.currentTarget.value)}><option value="all">All personas</option>{referenceGroups.map(p=><option key={p.id} value={p.id}>{p.name} ({p.photos.length})</option>)}</select></label>}
 {source==='device'&&uploadGroup&&<p className="mb-3 text-xs text-slate-300">Uploads are saved to {uploadGroup} in your Library.</p>}
 {source==='device'?<button type="button" disabled={busy} onClick={()=>input.current?.click()} className="btn-gold-primary px-4 py-3 text-sm">{busy?'Loading photos…':onUploadReferences?'Choose photos from device':'Choose from device'}</button>:<CarouselPhotoPicker format={format} label={purpose==='reference'?'Saved images':source==='persona'?'Persona images':'Saved library'} photos={source==='persona'?(purpose==='reference'?referencePhotos:personaPhotos):libraryPhotos} value={value} onChange={onChoose}/>}
 {purpose==='reference'&&source==='persona'&&!referencePhotos.length&&<p className="text-xs text-slate-400 mt-3">{loading?'Loading saved images…':'No saved images in this group. Choose another persona or upload from your device.'}</p>}
 {purpose==='reference'&&source==='persona'&&libraryError&&<p role="status" className="text-xs text-amber-200 mt-3">{libraryError}</p>}
 {purpose!=='reference'&&source==='persona'&&!personaPhotos.length&&<p className="text-xs text-slate-400 mt-3">No persona reference images.</p>}
 {source==='library'&&!libraryPhotos.length&&<p className="text-xs text-slate-400 mt-3">No saved images yet. Choose a persona image or upload from your device.</p>}
 <input ref={input} type="file" accept="image/*" multiple={Boolean(onUploadReferences)} hidden onChange={async event=>{
   const files=Array.from(event.currentTarget.files ?? []);
   event.currentTarget.value='';
   if(!files.length)return;
   setBusy(true);
   setError('');
   try {
     if(onUploadReferences){
       const photos:{url:string;name:string}[]=[];
       for(const file of files){
         photos.push({url:await processImageFile(file),name:file.name});
       }
       await onUploadReferences(photos);
     }else{
       onChoose(await processImageFile(files[0]));
     }
   }catch(err){
     setError(err instanceof Error ? err.message : 'Could not load the selected photos.');
   }finally{
     setBusy(false);
   }
 }}/>{error&&<p role="alert" className="text-red-300 text-sm mt-3">{error}</p>}
 </dialog>
}
