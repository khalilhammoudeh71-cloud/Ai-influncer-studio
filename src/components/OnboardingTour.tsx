import { ArrowRight } from 'lucide-react';

const TASKS = [
  ['image', 'Generate an image', '/assets/create-hub/image-studio.jpg'],
  ['video', 'Create a video', '/assets/create-hub/video-studio.jpg'],
  ['talking-avatar', 'Make a talking avatar', '/assets/create-hub/talking-avatar.jpg'],
  ['edit', 'Edit media', '/assets/create-hub/edit-upscale.jpg'],
  ['planner', 'Plan social posts', '/examples/showcase_amalfi_villa.png'],
  ['content-pack', 'Create a content pack', '/examples/showcase_haute_couture.png'],
] as const;

export type LaunchTask = typeof TASKS[number][0];

export default function OnboardingTour({ onComplete }: { onComplete: (task?: LaunchTask) => void }) {
  return (
    <div className="studio-public-theme fixed inset-0 z-[9999] overflow-y-auto bg-[var(--bg-base)] text-[var(--text-primary)]">
      <main className="mx-auto flex min-h-full w-[92%] max-w-[960px] flex-col items-center justify-center py-6 text-center">
        <h1 className="text-[clamp(35px,5vw,57px)] font-normal leading-[1.06] tracking-[-0.045em]" style={{ fontFamily: 'var(--studio-display)' }}>
          Choose a starting point
        </h1>
        <p className="mb-6 mt-3 text-[15px] text-[var(--text-secondary)]">Pick a task or go straight to your studio.</p>
        <section aria-label="Choose a task" className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          {TASKS.map(([task, title, photo]) => (
            <button
              key={task}
              type="button"
              onClick={() => onComplete(task)}
              className="group relative flex h-[125px] cursor-pointer items-end overflow-hidden rounded-xl border border-white/15 bg-zinc-900 p-3 text-left text-sm font-semibold text-white hover:border-[#e8c578] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8c578] sm:h-[clamp(110px,21svh,178px)] sm:p-4 sm:text-base"
            >
              <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_36%] motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" />
              <span className="absolute inset-0 bg-[linear-gradient(transparent_18%,rgba(8,8,9,.95))]" />
              <span className="relative">{title}</span>
            </button>
          ))}
        </section>
        <button
          type="button"
          onClick={() => onComplete()}
          className="mt-6 inline-flex min-h-13 cursor-pointer items-center justify-center gap-5 rounded-xl bg-[#e8c578] px-7 py-4 font-semibold text-[#181511] hover:bg-[#ffda86] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8c578]"
        >
          Continue to App <ArrowRight size={20} aria-hidden="true" />
        </button>
      </main>
    </div>
  );
}
