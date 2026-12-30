import React from 'react';
import { AudioLines, CheckCircle2, Mic, SlidersHorizontal, Zap, type LucideIcon } from 'lucide-react';
import { voiceCloningModel, voiceSamplePolicy } from '../../shared/voiceCloningModels';

type ModeProps<T extends string> = { value: T; onChange: (next: T) => void; disabled?: boolean };

function VoiceModes<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: ModeProps<T> & {
  label: string;
  options: { id: T; title: string; icon: LucideIcon; detail: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map(({ id, title, icon: Icon, detail }) => (
        <button
          type="button"
          key={id}
          disabled={disabled}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          aria-label={title}
          aria-describedby={'voice-mode-' + id}
          className="min-w-0 space-y-1 rounded-xl border border-white/15 p-3 text-left transition-colors hover:bg-white/5 focus-visible:outline-offset-2 focus-visible:outline-[#E7C477] disabled:opacity-70 aria-pressed:border-[#E7C477] aria-pressed:bg-[#E7C477]/10 aria-pressed:text-[#E7C477]"
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Icon size={16} aria-hidden className="shrink-0" />
            {title}
            {value === id && <CheckCircle2 size={15} aria-hidden className="ml-auto shrink-0" />}
          </span>
          <span id={'voice-mode-' + id} className="block text-xs leading-5 text-zinc-300">
            {detail}
          </span>
        </button>
      ))}
    </div>
  );
}

export type CloneMode = 'instant' | 'professional';

export function CloneModes({ engine, ...props }: ModeProps<CloneMode> & { engine: string }) {
  const model = voiceCloningModel(engine);
  const sample =
    engine === 'elevenlabs'
      ? 'One sample, 10 sec minimum. Aim for 1–2 min.'
      : model
        ? voiceSamplePolicy(model).label + '.'
        : 'Short recording.';
  return (
    <VoiceModes<CloneMode>
      {...props}
      label="Cloning method"
      options={[
        {
          id: 'instant',
          title: 'Instant Voice Clone',
          icon: Zap,
          detail: sample + ' Use clear speech from one speaker with permission.',
        },
        {
          id: 'professional',
          title: 'Professional Voice Clone',
          icon: Mic,
          detail:
            'Aim for 30+ min of your own clean speech. Voice verification and a Creator plan or higher required.',
        },
      ]}
    />
  );
}

export function ChangeModes(props: ModeProps<'changer' | 'remix'>) {
  return (
    <VoiceModes
      {...props}
      label="Voice editing mode"
      options={[
        {
          id: 'changer',
          title: 'Voice Changer',
          icon: AudioLines,
          detail: 'Replace the speaker in a recording while keeping the delivery.',
        },
        {
          id: 'remix',
          title: 'Voice Remixer',
          icon: SlidersHorizontal,
          detail: 'Describe a new accent or style and compare voice previews.',
        },
      ]}
    />
  );
}
