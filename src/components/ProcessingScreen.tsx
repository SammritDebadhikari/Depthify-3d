import { Check, Loader2, Layers, ScanLine, Sparkles, X } from 'lucide-react';
import type { ProcessingProgress, ProcessingStepId } from '../types/depthify';

interface ProcessingScreenProps {
  previewUrl: string | null;
  progress: ProcessingProgress;
  onCancel: () => void;
}

const STEPS: { id: ProcessingStepId; label: string; icon: typeof ScanLine }[] = [
  { id: 'depth', label: 'Analyzing depth...', icon: ScanLine },
  { id: 'mesh', label: 'Building 3D mesh...', icon: Layers },
  { id: 'texture', label: 'Applying textures...', icon: Sparkles },
];

export function ProcessingScreen({ previewUrl, progress, onCancel }: ProcessingScreenProps) {
  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-4 pb-10 pt-20 sm:px-6">
      {/* Ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 studio-dot-grid opacity-30 [mask-image:radial-gradient(ellipse_at_center,black_18%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="animate-subtle-glow pointer-events-none fixed left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/[0.1] blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-[400px] animate-fade-in-up">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          {/* Scanning preview window */}
          <div className="relative mx-auto mb-6 aspect-square w-44 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 shadow-inner sm:w-48">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Source image being converted to 3D"
                className="h-full w-full object-cover opacity-55 saturate-75"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-950/50 via-zinc-950 to-indigo-950/50">
                <div className="h-16 w-16 animate-spin rounded-full border-2 border-cyan-400/20 border-t-cyan-300" />
              </div>
            )}

            {/* Subtle wireframe grid overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(103,232,249,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(103,232,249,0.18) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* Animated scanning laser beam */}
            <div
              aria-hidden="true"
              className="animate-scan-beam pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-cyan-400/35 to-cyan-300/80"
            >
              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-cyan-200 shadow-[0_0_16px_3px_rgba(34,211,238,0.9)]" />
            </div>

            {/* Corner brackets */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-2">
              <span className="absolute left-0 top-0 h-3.5 w-3.5 rounded-tl-md border-l-2 border-t-2 border-cyan-300/75" />
              <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-tr-md border-r-2 border-t-2 border-cyan-300/75" />
              <span className="absolute bottom-0 left-0 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 border-cyan-300/75" />
              <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-br-md border-b-2 border-r-2 border-cyan-300/75" />
            </div>
          </div>

          {/* Active stage title & percentage */}
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              {progress.stageLabel}
            </h2>
            <span className="font-mono-tech text-xs font-medium text-cyan-300">
              {progress.percent}%
            </span>
          </div>

          {/* Progress bar */}
          <div className="mb-5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 shadow-[0_0_12px_rgba(34,211,238,0.65)] transition-[width] duration-200 ease-out"
              style={{ width: `${Math.max(4, progress.percent)}%` }}
            />
          </div>

          {/* Staged checklist */}
          <ul className="space-y-2.5">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const isCompleted = index < progress.stageIndex || progress.percent >= 100;
              const isActive = index === progress.stageIndex && progress.percent < 100;

              return (
                <li
                  key={step.id}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-all duration-300 ${
                    isActive
                      ? 'border-cyan-400/30 bg-cyan-400/[0.07] text-white'
                      : isCompleted
                        ? 'border-white/[0.05] bg-white/[0.02] text-zinc-300'
                        : 'border-transparent bg-transparent text-zinc-500'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isCompleted
                        ? 'bg-emerald-400/15 text-emerald-300'
                        : isActive
                          ? 'bg-cyan-400/15 text-cyan-200'
                          : 'bg-white/[0.04] text-zinc-600'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    ) : isActive ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className={isActive ? 'font-medium' : ''}>{step.label}</span>
                </li>
              );
            })}
          </ul>

          {/* Cancel button */}
          <button
            type="button"
            onClick={onCancel}
            className="mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs font-medium text-zinc-400 transition-colors hover:border-white/15 hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    </main>
  );
}
