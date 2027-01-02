import { useState } from 'react';

interface PersonaAvatarProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackSrc?: string;
}

const DEFAULT_FALLBACK = '/demo/ai_sample_influencer.png';

export default function PersonaAvatar({
  src,
  alt,
  className,
  fallbackSrc,
}: PersonaAvatarProps) {
  const sources = Array.from(new Set([src, fallbackSrc, DEFAULT_FALLBACK].filter(Boolean))) as string[];
  return <AvatarImage key={JSON.stringify(sources)} sources={sources} alt={alt} className={className} />;
}

function AvatarImage({sources, alt, className}: Pick<PersonaAvatarProps, 'alt' | 'className'> & {sources: string[]}) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const currentSrc = sources[sourceIndex];
  if (!currentSrc) return (
    <span role="img" aria-label={alt || 'Persona'} className={className}>
      <span className="grid h-full w-full place-items-center bg-white/5 text-[12px] font-semibold">
        {Array.from(alt?.trim() || '?')[0]}
      </span>
    </span>
  );

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      onError={() => {
        setSourceIndex(index => index + 1);
      }}
    />
  );
}
