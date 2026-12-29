import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Hand } from 'lucide-react';
import type { ConversionResult, LightingPreset, MeshShape, ViewerBackground } from '../types/depthify';
import { formatBytes, formatCount, toGlbFilename, toStlFilename } from '../utils/format';
import { ThreeCanvas, type ThreeCanvasHandle } from './ThreeCanvas';
import { ViewerToolbar } from './ViewerToolbar';

interface ViewerScreenProps {
  result: ConversionResult;
  onDownload: () => void;
  onBackToUpload: () => void;
}

const BG_ORDER: ViewerBackground[] = ['dark', 'studio', 'grid'];

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ViewerScreen({ result, onDownload, onBackToUpload }: ViewerScreenProps) {
  const canvasRef = useRef<ThreeCanvasHandle>(null);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [background, setBackground] = useState<ViewerBackground>('dark');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');
  const [meshShape, setMeshShape] = useState<MeshShape>('plane');
  const [depthIntensity, setDepthIntensity] = useState(1.0);
  const [isExportingGlb, setIsExportingGlb] = useState(false);
  const [isExportingStl, setIsExportingStl] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [showHint, setShowHint] = useState(true);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState({
    vertices: result.stats.vertices,
    triangles: result.stats.triangles,
  });

  // Gently fade out gesture hint after a few seconds
  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 4500);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCycleBackground = useCallback(() => {
    setBackground((prev) => {
      const idx = BG_ORDER.indexOf(prev);
      return BG_ORDER[(idx + 1) % BG_ORDER.length];
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  const handleFirstInteract = useCallback(() => {
    setShowHint(false);
  }, []);

  const handleDownloadGlb = useCallback(async () => {
    setIsExportingGlb(true);
    try {
      const blob = await canvasRef.current?.exportGlb();
      if (blob) {
        const baseName = result.filename || 'depthify-model';
        const exportName =
          meshShape === 'plane'
            ? toGlbFilename(baseName)
            : toGlbFilename(`${baseName.replace(/\.glb$/i, '')}-${meshShape}`);
        triggerBlobDownload(blob, exportName);
      } else {
        onDownload();
      }
    } catch {
      onDownload();
    } finally {
      setIsExportingGlb(false);
    }
  }, [meshShape, onDownload, result.filename]);

  const handleDownloadStl = useCallback(() => {
    setIsExportingStl(true);
    try {
      const blob = canvasRef.current?.exportStl();
      if (blob) {
        const baseName = result.filename || 'depthify-model';
        const exportName =
          meshShape === 'plane'
            ? toStlFilename(baseName)
            : toStlFilename(`${baseName.replace(/\.glb$/i, '')}-${meshShape}`);
        triggerBlobDownload(blob, exportName);
      }
    } finally {
      setIsExportingStl(false);
    }
  }, [meshShape, result.filename]);

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {/* Full-bleed interactive 3D viewport */}
      <ThreeCanvas
        ref={canvasRef}
        modelUrl={result.modelUrl}
        sourcePreviewUrl={result.sourcePreviewUrl}
        wireframe={wireframe}
        autoRotate={autoRotate}
        background={background}
        lightingPreset={lightingPreset}
        meshShape={meshShape}
        depthIntensity={depthIntensity}
        resetSignal={resetSignal}
        onModelMetrics={setMetrics}
        onFirstInteract={handleFirstInteract}
        onError={setViewerError}
      />

      {/* Minimal top-left metadata chip & optional original 2D thumbnail */}
      <div
        className="pointer-events-none fixed left-4 top-[4.25rem] z-20 flex flex-col gap-2 sm:left-6 sm:top-[4.6rem]"
      >
        <div className="glass-chip pointer-events-auto flex items-center gap-2.5 rounded-2xl p-1.5 pr-3">
          {result.sourcePreviewUrl && (
            <img
              src={result.sourcePreviewUrl}
              alt="Original 2D source"
              className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
            />
          )}
          <div className="min-w-0">
            <p className="max-w-[160px] truncate text-xs font-medium text-zinc-100 sm:max-w-[260px]">
              {result.filename}
            </p>
            <p className="font-mono-tech text-[10px] text-zinc-400">
              {formatCount(metrics.triangles)} tris &middot; {formatBytes(result.stats.fileSizeBytes)}
            </p>
          </div>
        </div>
      </div>

      {/* Subtle gesture hint pill above toolbar */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-[9.25rem] z-20 flex justify-center px-4 transition-opacity duration-500 sm:bottom-[8.8rem] ${
          showHint && !viewerError ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="glass-chip flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-zinc-200/90">
          <Hand className="h-3.5 w-3.5 text-cyan-300" />
          <span className="sm:hidden">Drag to rotate &middot; Pinch to zoom</span>
          <span className="hidden sm:inline">Drag to rotate &middot; Scroll to zoom &middot; Right-drag to pan</span>
        </div>
      </div>

      {/* Error banner if WebGL or GLB parse fails */}
      {viewerError && (
        <div className="fixed inset-x-4 top-1/2 z-30 mx-auto max-w-sm -translate-y-1/2">
          <div className="glass-panel flex flex-col items-center gap-3 rounded-2xl p-6 text-center">
            <AlertCircle className="h-8 w-8 text-rose-400" />
            <p className="text-sm text-zinc-200">{viewerError}</p>
            <button
              type="button"
              onClick={onBackToUpload}
              className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
            >
              Back to upload
            </button>
          </div>
        </div>
      )}

      {/* Floating bottom toolbar with depth, lighting & export controls */}
      <ViewerToolbar
        wireframe={wireframe}
        autoRotate={autoRotate}
        background={background}
        lightingPreset={lightingPreset}
        meshShape={meshShape}
        depthIntensity={depthIntensity}
        isExportingGlb={isExportingGlb}
        isExportingStl={isExportingStl}
        onResetCamera={handleResetCamera}
        onToggleWireframe={() => setWireframe((v) => !v)}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        onCycleBackground={handleCycleBackground}
        onSelectLighting={setLightingPreset}
        onSelectShape={setMeshShape}
        onDepthIntensityChange={setDepthIntensity}
        onDownloadGlb={handleDownloadGlb}
        onDownloadStl={handleDownloadStl}
      />
    </main>
  );
}
