import { Phone, Video } from 'lucide-react';

export const videoDisclosure = 'Start live video with your avatar. LemonSlice and LiveKit process the photo and replies. Uses paid video minutes. Your camera stays off.';

type Props = { disabled?: boolean; dial: (video: boolean) => void; expanded?: boolean };

function prepareVideoTools() {
  const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (network?.saveData || (network?.effectiveType && network.effectiveType !== '4g')) return;
  void import('./portrait').then(module => module.warmPortraitDetector()).catch(() => {});
}

export function CallButtons({ disabled, dial, expanded }: Props) {
  const label = expanded ? '' : 'hidden sm:inline';
  const style = 'inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-2.5 rounded-xl font-semibold text-xs disabled:opacity-40 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white ';
  return <>
    <button type="button" aria-label="Voice call" title="Voice call" disabled={disabled}
      className={style + 'bg-[#e7c477]/15 text-[#f2d58d]'} onClick={() => dial(false)}>
      <Phone size={17} aria-hidden /><span className={label}>Voice call</span>
    </button>
    <button type="button" aria-label="Video call" title={videoDisclosure} aria-description={videoDisclosure}
      onPointerEnter={disabled ? undefined : prepareVideoTools} onFocus={prepareVideoTools}
      disabled={disabled} className={style + 'bg-[#e7c477] text-[#19160f]'} onClick={() => dial(true)}>
      <Video size={18} aria-hidden /><span className={label}>Video call</span>
    </button>
  </>;
}
