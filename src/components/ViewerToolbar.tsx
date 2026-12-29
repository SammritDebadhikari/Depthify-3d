import { useEffect, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  Circle,
  Cone,
  Cylinder,
  Download,
  Grid3x3,
  Layers,
  LayoutGrid,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Sunset,
  Torus,
} from 'lucide-react';
import type { LightingPreset, MeshShape, ViewerBackground } from '../types/depthify';

interface ViewerToolbarProps {
  wireframe: boolean;
  autoRotate: boolean;
  background: ViewerBackground;
  lightingPreset: LightingPreset;
  meshShape: MeshShape;
  depthIntensity: number;
  isExportingGlb: boolean;
  isExportingStl: boolean;
  onResetCamera: () => void;
  onToggleWireframe: () => void;
  onToggleAutoRotate: () => void;
  onCycleBackground: () => void;
  onSelectLighting: (preset: LightingPreset) => void;
  onSelectShape: (shape: MeshShape) => void;
  onDepthIntensityChange: (value: number) => void;
  onDownloadGlb: () => void;
  onDownloadStl: () => void;
}

const BG_META: Record<ViewerBackground, { label: string; icon: typeof Moon }> = {
  dark: { label: 'Dark', icon: Moon },
  studio: { label: 'Studio', icon: Sun },
  grid: { label: 'Grid', icon: LayoutGrid },
};

const LIGHTING_OPTIONS: { id: LightingPreset; label: string; icon: typeof Sun }[] = [
  { id: 'studio', label: 'Studio', icon: Sun },
  { id: 'neon', label: 'Neon', icon: Sparkles },
  { id: 'sunset', label: 'Warm Sunset', icon: Sunset },
];

const SHAPE_OPTIONS: { id: MeshShape; label: string; icon: typeof Box }[] = [
  { id: 'plane', label: 'Plane', icon: Square },
  { id: 'sphere', label: 'Sphere', icon: Circle },
  { id: 'cylinder', label: 'Cylinder', icon: Cylinder },
  { id: 'box', label: 'Box', icon: Box },
  { id: 'torus', label: 'Torus', icon: Torus },
  { id: 'cone', label: 'Cone', icon: Cone },
];

export function ViewerToolbar({
  wireframe,
  autoRotate,
  background,
  lightingPreset,
  meshShape,
  depthIntensity,
  isExportingGlb,
  isExportingStl,
  onResetCamera,
  onToggleWireframe,
  onToggleAutoRotate,
  onCycleBackground,
  onSelectLighting,
  onSelectShape,
  onDepthIntensityChange,
  onDownloadGlb,
  onDownloadStl,
}: ViewerToolbarProps) {
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const shapeMenuRef = useRef<HTMLDivElement>(null);
  const BgIcon = BG_META[background].icon;
  const activeShape = SHAPE_OPTIONS.find((s) => s.id === meshShape) ?? SHAPE_OPTIONS[0];
  const ActiveShapeIcon = activeShape.icon;

  // Close shape menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!shapeMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (shapeMenuRef.current && !shapeMenuRef.current.contains(e.target as Node)) {
        setShapeMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShapeMenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [shapeMenuOpen]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-4 sm:pb-6"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      {/* Compact secondary bar: Depth Intensity slider + Lighting Preset switcher + Shape Selector */}
      <div className="glass-panel pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl px-3 py-2 sm:flex-nowrap sm:gap-3 sm:rounded-full sm:px-4">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <label
            htmlFor="depth-intensity-slider"
            className="text-[11px] font-medium whitespace-nowrap text-zinc-300"
          >
            Depth
          </label>
          <input
            id="depth-intensity-slider"
            type="range"
            min={0.1}
            max={2.5}
            step={0.05}
            value={depthIntensity}
            onChange={(e) => onDepthIntensityChange(parseFloat(e.target.value))}
            aria-label="Depth intensity"
            className="depth-slider w-24 sm:w-28"
          />
          <span className="font-mono-tech w-9 text-right text-[11px] font-medium text-cyan-200">
            {depthIntensity.toFixed(1)}x
          </span>
        </div>

        <span aria-hidden="true" className="hidden h-4 w-px bg-white/10 sm:block" />

        <div
          role="group"
          aria-label="Lighting preset"
          className="flex items-center gap-1 rounded-full bg-white/[0.04] p-0.5 ring-1 ring-white/[0.06]"
        >
          {LIGHTING_OPTIONS.map((preset) => {
            const Icon = preset.icon;
            const active = lightingPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectLighting(preset.id)}
                aria-pressed={active}
                title={`${preset.label} lighting`}
                className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-all active:scale-[0.96] ${
                  active
                    ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-300/35'
                    : 'text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="whitespace-nowrap">
                  {preset.id === 'sunset' ? 'Sunset' : preset.label}
                </span>
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="hidden h-4 w-px bg-white/10 sm:block" />

        {/* Compact 3D Shape / Geometry Mode dropdown */}
        <div ref={shapeMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShapeMenuOpen((open) => !open)}
            aria-haspopup="listbox"
            aria-expanded={shapeMenuOpen}
            aria-label="3D shape projection mode"
            title={`Shape: ${activeShape.label} (click to switch)`}
            className="flex h-7 items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 text-[11px] font-medium text-zinc-200 ring-1 ring-white/[0.08] transition-all hover:bg-white/[0.1] active:scale-[0.96]"
          >
            <ActiveShapeIcon className="h-3 w-3 shrink-0 text-cyan-300" />
            <span className="whitespace-nowrap">{activeShape.label}</span>
            <ChevronDown
              className={`h-3 w-3 shrink-0 text-zinc-400 transition-transform duration-200 ${
                shapeMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {shapeMenuOpen && (
            <div
              role="listbox"
              aria-label="Select 3D shape"
              className="glass-panel absolute bottom-full right-0 mb-2 grid w-44 grid-cols-2 gap-1 rounded-2xl p-1.5 shadow-2xl"
            >
              {SHAPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = meshShape === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onSelectShape(option.id);
                      setShapeMenuOpen(false);
                    }}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-medium transition-all active:scale-[0.96] ${
                      active
                        ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-300/35'
                        : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Primary viewer action bar */}
      <nav
        aria-label="3D viewer controls"
        className="glass-panel pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1.5 sm:gap-1.5 sm:rounded-full sm:p-2"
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

        <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-white/10" />

        {/* Download (.STL) */}
        <button
          type="button"
          onClick={onDownloadStl}
          disabled={isExportingStl}
          aria-label="Download .STL model"
          title="Download 3D model (.STL for 3D printing)"
          className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-zinc-100 transition-all hover:bg-white/[0.13] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:rounded-full sm:px-3.5"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2.2} />
          <span>{isExportingStl ? '...' : '.STL'}</span>
        </button>

        {/* Download (.GLB) */}
        <button
          type="button"
          onClick={onDownloadGlb}
          disabled={isExportingGlb}
          aria-label="Download .GLB model"
          title="Download 3D model (.GLB)"
          className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-400 px-3.5 text-xs font-semibold text-zinc-950 shadow-[0_6px_20px_-6px_rgba(34,211,238,0.55)] transition-all hover:brightness-110 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:rounded-full sm:px-4"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2.4} />
          <span className="hidden sm:inline">{isExportingGlb ? 'Exporting...' : 'Download .GLB'}</span>
          <span className="sm:hidden">{isExportingGlb ? '...' : '.GLB'}</span>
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
