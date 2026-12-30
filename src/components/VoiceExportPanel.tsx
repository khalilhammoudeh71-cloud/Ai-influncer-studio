import {useAgentBrief} from './AgentBrief';
import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import type { ExportFormat } from '../utils/voiceExport';

export default function VoiceExportPanel({title = 'Export format', format, setFormat, audio, after, ready, video, filename, busy, setBusy, setError}: {
  title?:string; format: ExportFormat; setFormat:(value:ExportFormat)=>void;
  audio?: AudioBuffer; after?: string; ready: boolean; video?: File; filename: string; busy: string;
  setBusy:(status:string)=>void; setError:(message:string)=>void;
}) {
  const brief=useAgentBrief('voice-dub','voice-isolate','voice-song');
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function download() {
    if (lock.current || !ready || format === 'wav') return;
    lock.current = true;
    const action = 'Encoding ' + format.toUpperCase();
    setError(''); setBusy(action + '…');
    try {
      const {exportVoice} = await import('../utils/voiceExport');
      const result = await exportVoice(format, audio!, video, fraction => {
        if (mounted.current) setBusy(action + ' · ' + Math.min(99, Math.round(fraction * 100)) + '%');
      });
      if (!mounted.current) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(result);
      link.download = filename + '.' + format;
      document.body.append(link);
      link.click();
      brief?.result?.('Exported '+format.toUpperCase()+'.', new File([result],link.download,{type:result.type}));
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      if (mounted.current) setError('Could not encode ' + format.toUpperCase() + ' in this browser. Try Chrome or download the enhanced WAV.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy('');
    }
  }
  return <>
      <fieldset className="vi-formats" disabled={!!busy}>
        <legend>{title}</legend>
        <div>{(['wav','mp3','m4a','mp4'] as const).map(value =>
          <button key={value} type="button" aria-pressed={format === value} onClick={() => {setFormat(value); setError('');}}>
            {value.toUpperCase()}
          </button>
        )}</div>
        <p>{format === 'wav' ? 'Uncompressed audio · 16-bit PCM' : format === 'mp3' ? 'MP3 audio · 160 kbps'
          : format === 'm4a' ? 'AAC audio · 160 kbps' : video ? 'Original picture with your enhanced soundtrack' : 'Animated waveform with your enhanced soundtrack'}</p>
      </fieldset>
      {ready && !busy && format === 'wav'
        ? <a className="vi-primary" onClick={()=>{
          if (brief && after?.startsWith('blob:')) void fetch(after).then(r=>r.blob()).then(blob=>
            brief.result?.('Exported WAV.',new File([blob],filename+'.wav',{type:'audio/wav'}))).catch(()=>brief.result?.('WAV prepared for download.'));
        }} href={after} download={filename + '.wav'}><Download size={18}/> Download WAV</a>
        : <button type="button" className="vi-primary" disabled={!ready || !!busy || format === 'wav'} onClick={() => void download()}>
          <Download size={18}/> Download {format.toUpperCase()}</button>}
  </>;
}
