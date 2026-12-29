import {
  Download,
  Grid3x3,
  LayoutGrid,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type { ViewerBackground } from '../types/depthify';

interface ViewerToolbarProps {
  wireframe: boolean;
  autoRotate: boolean;
  background: ViewerBackground;
  onResetCamera: () => void;
  onToggleWireframe: () => void;
  onToggleAutoRotate: () => void;
  onCycleBackground: () => void;
  onDownload: () => void;
}

const BG_META: Record<ViewerBackground, { label: string; icon: typeof Moon }> = {
  dark: { label: 'Dark', icon: Moon },
  studio: { label: 'Studio', icon: Sun },
  grid: { label: 'Grid', icon: LayoutGrid },
};

export function ViewerToolbar({
  wireframe,
  autoRotate,
  background,
  onResetCamera,
  onToggleWireframe,
  onToggleAutoRotate,
  onCycleBackground,
  onDownload,
}: ViewerToolbarProps) {
  const BgIcon = BG_META[background].icon;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-4 sm:pb-6"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="3D viewer controls"
        className="glass-panel pointer-events-auto flex max-w-full items-center gap-1 rounded-2xl p-1.5 sm:gap-1.5 sm:rounded-full sm:p-2"
      >
        {/* Reset Camera */}
        <ToolbarButton
          onClick={onResetCamera}
          label="Reset"
          title="Reset camera view"
          icon={<RotateCcw className="h-4 w-4" />}
        />

        {/* Wireframe Toggle */}
        <ToolbarButton
          onClick={onToggleWireframe}
          active={wireframe}
          label="Wireframe"
          title="Toggle wireframe mesh"
          icon={<Grid3x3 className="h-4 w-4" />}
        />

        {/* Auto-Rotate Toggle */}
        <ToolbarButton
          onClick={onToggleAutoRotate}
          active={autoRotate}
          label="Rotate"
          title="Toggle auto-rotate"
          icon={
            <RefreshCw
              className={`h-4 w-4 ${autoRotate ? 'animate-[spin_6s_linear_infinite]' : ''}`}
            />
          }
        />

        {/* Background Cycle (Dark / Studio / Grid) */}
        <ToolbarButton
          onClick={onCycleBackground}
          label={BG_META[background].label}
          title={`Background: ${BG_META[background].label} (tap to switch)`}
          icon={<BgIcon className="h-4 w-4" />}
        />

        <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-white/10" />

        {/* Download (.GLB) */}
        <button
          type="button"
          onClick={onDownload}
          aria-label="Download .GLB model"
          title="Download 3D model (.GLB)"
          className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-400 px-3.5 text-xs font-semibold text-zinc-950 shadow-[0_6px_20px_-6px_rgba(34,211,238,0.55)] transition-all hover:brightness-110 active:scale-[0.96] sm:h-9 sm:rounded-full sm:px-4"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2.4} />
          <span className="hidden sm:inline">Download .GLB</span>
          <span className="sm:hidden">.GLB</span>
        </button>
      </nav>
    </div>
  );
}

interface ToolbarButtonProps {
  icon: React.ReactNode;
  label: string;
  title: string;
  active?: boolean;
  onClick: () => void;
}

function ToolbarButton({ icon, label, title, active = false, onClick }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`flex h-10 min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-medium transition-all active:scale-[0.95] sm:h-9 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3 sm:text-xs ${
        active
          ? 'bg-cyan-400/18 text-cyan-200 ring-1 ring-cyan-300/35'
          : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
      }`}
    >
      {icon}
      <span className="leading-none">{label}</span>
    </button>
  );
}
