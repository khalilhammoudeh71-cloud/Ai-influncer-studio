import { useState } from 'react';
import { verifyMediaOutput, type AgentOutputCheck } from '../../shared/agentIntelligence';

export function AgentOutputChecks({ checks }: { checks: AgentOutputCheck[] }) {
  if (!checks.length) return null;
  return <ul aria-label="Output checks" className="space-y-1 px-2 py-1 text-xs">
    {checks.map(check => <li key={check.label} className={check.passed ? 'text-zinc-300' : 'text-amber-200'}>
      {check.label} · {check.passed ? 'Matches' : 'Differs'} · {check.detail}
    </li>)}
  </ul>;
}

export function AgentResultMedia({ src, video, expected }: {
  src: string;
  video: boolean;
  expected: { aspectRatio?: unknown; duration?: unknown };
}) {
  const [actual, setActual] = useState<{ duration?: number; width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  return <>
    {video ? <video src={src} controls preload="metadata" className="w-full max-h-64 object-contain"
      onError={() => setFailed(true)}
      onLoadedMetadata={({ currentTarget: media }) => {
        setFailed(false);
        setActual({ duration: media.duration, width: media.videoWidth, height: media.videoHeight });
      }} /> : <img src={src} alt="Result" className="w-full max-h-64 object-contain"
      onError={() => setFailed(true)}
      onLoad={({ currentTarget: image }) => {
        setFailed(false);
        setActual({ width: image.naturalWidth, height: image.naturalHeight });
      }} />}
    {failed ? <p role="status" className="px-2 py-1 text-xs text-amber-200">Media could not be opened for verification.</p>
      : actual && <AgentOutputChecks checks={verifyMediaOutput(expected, actual)} />}
  </>;
}
