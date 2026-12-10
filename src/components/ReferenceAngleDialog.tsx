import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCw, Check } from 'lucide-react';
import { REFERENCE_ANGLES, renderReferenceAngle, type ReferenceAngle, type ReferenceAngleRequest } from '../../shared/referenceAngle';
import type { IdentityReference, IdentityView } from '../../shared/personaIdentitySet';
import './ReferenceAngleDialog.css';

export default function ReferenceAngleDialog({source,view,render,onApprove,onClose}:{
  source:string;view:IdentityView;
  render:(request:ReferenceAngleRequest)=>Promise<{imageUrl?:string}>;
  onApprove:(candidate:IdentityReference)=>Promise<void>;
  onClose:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [angle,setAngle]=useState<ReferenceAngle>(view==='front'?'front':view==='profile'?'profile-left':'three-quarter-left');
  const [candidate,setCandidate]=useState<IdentityReference|null>(null);
  const [renderedAngle,setRenderedAngle]=useState<ReferenceAngle|null>(null);
  const [busy,setBusy]=useState<'rendering'|'checking'|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  const generate=async()=>{
    if(busy)return;
    setBusy('rendering');setError('');setCandidate(null);setRenderedAngle(null);
    try {setCandidate(await renderReferenceAngle(source,angle,render));setRenderedAngle(angle);}
    catch(err){setError(err instanceof Error?err.message:'Could not render this view. Try again.');}
    finally{setBusy(null);}
  };
  const approve=async()=>{
    if(busy || !candidate || renderedAngle!==angle)return;
    setBusy('checking');setError('');
    try{await onApprove(candidate);onClose();}
    catch(err){setError(err instanceof Error?err.message:'Could not approve this preview. Try again.');}
    finally{setBusy(null);}
  };
  return <dialog ref={dialog} className="reference-angle-dialog" aria-labelledby="reference-angle-title"
    onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <header><div><h2 id="reference-angle-title">Preview a new angle</h2><p>Render a view, compare it, then choose whether to add it.</p></div>
      <button type="button" onClick={onClose} disabled={!!busy}>Close</button></header>
    <div className="reference-angle-comparison">
      <figure><img src={source} alt="Original reference photo"/><figcaption>Original reference</figcaption></figure>
      <figure>{candidate?<img src={candidate.image} alt={`Rendered ${REFERENCE_ANGLES.find(item=>item.id===renderedAngle)?.label || 'angle'} preview`}/>:<div className="reference-angle-placeholder" role="status">{busy==='rendering'?<><Loader2 size={24} className="animate-spin"/><span>Rendering your view…</span></>:<span>Your preview appears here.</span>}</div>}
        <figcaption>{candidate?'Rendered preview · not approved':'Rendered preview'}</figcaption></figure>
    </div>
    <div className="reference-angle-actions">
      <label>Camera angle<select value={angle} disabled={!!busy} onChange={event=>{setAngle(event.target.value as ReferenceAngle);setCandidate(null);setRenderedAngle(null);setError('');}}>
        {REFERENCE_ANGLES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <button type="button" disabled={!!busy} onClick={()=>void generate()}><RotateCw size={16}/>{busy==='rendering'?'Rendering…':candidate?'Render again':'Render view'}</button>
      <button type="button" className="reference-angle-confirm" disabled={!!busy || !candidate || renderedAngle!==angle} onClick={()=>void approve()}>
        {busy==='checking'?<Loader2 size={16} className="animate-spin"/>:<Check size={16}/>}{busy==='checking'?'Checking identity…':'Check & add reference'}
      </button>
    </div>
    <p className="reference-angle-note">Rendering uses generation credits. Your original stays unchanged. Only a preview that passes the photo and identity checks can be added. Save changes to keep it with your persona.</p>
    {error&&<p className="reference-angle-error" role="alert">{error}</p>}
  </dialog>;
}
