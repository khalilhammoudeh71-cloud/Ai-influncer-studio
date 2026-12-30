import { useVoiceFile } from './AgentBrief';
import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { MAX_VOICE_SECONDS } from '../../shared/voiceIsolation';
import CloneRecorder from './CloneRecorder';

export default function VoiceInput({busy, load, setError, singing = false}: {
  busy: boolean; load: (file:File) => Promise<boolean>; setError: (message:string) => void; singing?:boolean;
}) {
  useVoiceFile(load);
  const [recording, setRecording] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return <>
      <input hidden ref={input} type="file" accept="audio/*,video/*,.m4a,.wav,.mp3,.flac,.mp4,.mov,.mkv,.webm"
        aria-label="Audio or video file" disabled={busy || recording} onChange={event => {
          const file = event.target.files?.[0];
          if (file) void load(file);
          event.target.value = '';
        }}/>
      <button className="vi-drop" data-active={drag} type="button" disabled={busy || recording}
        onClick={() => input.current?.click()} onDragOver={e => {e.preventDefault(); setDrag(true);}}
        onDragLeave={() => setDrag(false)} onDrop={e => {
          e.preventDefault(); setDrag(false);
          if (!busy && !recording && e.dataTransfer.files.length === 1) void load(e.dataTransfer.files[0]);
          else if (!busy && !recording) setError('Drop one audio or video file at a time.');
        }}>
        <span className="vi-icon"><Upload size={24}/></span>
        <strong>Choose audio or video</strong>
        <span>Drop a file here or browse your device</span>
        <small>MP3, WAV, M4A, MP4, MOV, WebM and more · 5 sec to 10 min</small>
        {singing && <small>No app file size cap · Depends on device memory</small>}
      </button>
      <div className="vi-recorder"><CloneRecorder singing={singing} label={singing ? 'Record singing' : 'Record audio'} limit={MAX_VOICE_SECONDS} disabled={busy}
        onActiveChange={setRecording} onStart={() => setError('')} onUse={load}/></div>
  </>;
}
