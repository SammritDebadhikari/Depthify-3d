import { Plus } from 'lucide-react';
import type { AppStage } from '../types/depthify';

interface HeaderProps {
  stage: AppStage;
  onNewUpload: () => void;
}

export function Header({ stage, onNewUpload }: HeaderProps) {
  const isViewer = stage === 'viewer';

  return (
    <header
      className={`fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3.5 sm:px-6 ${
        isViewer ? 'pointer-events-none' : ''
      }`}
      style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
    >
      {/* Brand mark */}
      <button
        type="button"
        onClick={onNewUpload}
        className={`group flex items-center gap-2.5 rounded-full transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
          isViewer ? 'pointer-events-auto glass-chip px-3 py-1.5 pr-4' : 'py-1'
        }`}
        aria-label="Depthify 3D Home"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400/20 via-zinc-900 to-indigo-500/25 ring-1 ring-white/15 transition-transform duration-300 group-hover:scale-105">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-4.5 w-4.5"
            aria-hidden="true"
          >
            <path
              d="M12 3.2L20 7.8V16.2L12 20.8L4 16.2V7.8L12 3.2Z"
              stroke="url(#brand-grad)"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M12 3.2V12M12 12L20 7.8M12 12L4 7.8"
              stroke="url(#brand-grad)"
              strokeWidth="1.4"
              strokeLinejoin="round"
              strokeOpacity="0.7"
            />
            <circle cx="12" cy="12" r="1.9" fill="#67e8f9" />
            <defs>
              <linearGradient
                id="brand-grad"
                x1="4"
                y1="3.2"
                x2="20"
                y2="20.8"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#67e8f9" />
                <stop offset="1" stopColor="#818cf8" />
              </linearGradient>
            </defs>
          </svg>
        </span>
        <span className="flex items-baseline gap-1.5 text-[15px] font-semibold tracking-tight text-white">
          Depthify
          <span className="font-mono-tech text-[11px] font-medium uppercase tracking-widest text-cyan-300/90">
            3D
          </span>
        </span>
      </button>

      {/* Right contextual action */}
      <div className="pointer-events-auto flex items-center gap-2">
        {isViewer ? (
          <button
            type="button"
            onClick={onNewUpload}
            className="glass-chip flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-zinc-100 transition-all hover:border-white/20 hover:bg-zinc-800/80 active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5 text-cyan-300" />
            <span>New</span>
          </button>
        ) : (
          <div className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-zinc-400 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/90 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
            <span>Demo Engine Ready</span>
          </div>
        )}
      </div>
    </header>
  );
}
