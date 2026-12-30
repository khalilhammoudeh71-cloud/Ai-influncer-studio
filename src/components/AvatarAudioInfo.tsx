import { isMiniMaxClone, voiceSamplePolicy, type VoiceCloningModel } from '../../shared/voiceCloningModels';
import { Clock3, FileAudio, Mic, MicOff } from 'lucide-react';
import { avatarAudioPolicy } from '../../shared/avatarModels';

export function canRecordAudio() {
  return typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export default function AvatarAudioInfo({id}: {id: string}) {
  const {files, min, max, recording} = avatarAudioPolicy(id);
  const duration = min ? `≥ ${min}s` : max ? `≤ ${max/60} min` : 'Limits unlisted';
  const detail = `Minimum ${min ? min + ' seconds' : 'not published'}. Maximum ${max ? max/60 + ' minutes' : 'not published'}.`;
  return <AudioInfo files={files} duration={duration} detail={detail} recording={recording} />;
}

export function CloneAudioInfo({model}: {model: VoiceCloningModel}) {
  const {files, seconds, label} = voiceSamplePolicy(model);
  if (!files) return <>{label}</>;
  const duration = isMiniMaxClone(model.id) ? '10–300s' : `≤ ${seconds}s${files > 1 ? ' total' : ''}`;
  return <AudioInfo files={files} duration={duration} detail={label + '. Longer samples are trimmed to ' + seconds + ' seconds.'} recording/>;
}

function AudioInfo({files,duration,detail,recording}:{files:number;duration:string;detail:string;recording:boolean}) {
  const mic = recording && canRecordAudio();
  const MicIcon = mic ? Mic : MicOff;
  return <span className="avatar-audio-info">
    <span title={files === 1 ? 'One audio file' : 'Multiple audio files'}><FileAudio size={13} aria-hidden/>{files === 1 ? '1 file' : `1–${files} files`}</span>
    <span title={detail}><Clock3 size={13} aria-hidden/><span aria-hidden>{duration}</span><span className="sr-only">{detail}</span></span>
    <span title={mic ? 'Record a microphone track before generating' : 'Recording unavailable in this browser'}><MicIcon size={13} aria-hidden/>{mic ? 'Record' : 'No mic'}</span>
  </span>;
}
