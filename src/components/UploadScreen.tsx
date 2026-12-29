import { useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Box,
  ImagePlus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { UploadedImageInfo } from '../types/depthify';
import { formatBytes } from '../utils/format';
import { SAMPLE_PRESETS, type SamplePreset } from '../utils/sampleImages';

interface UploadScreenProps {
  image: UploadedImageInfo | null;
  error: string | null;
  isLoadingSample: boolean;
  onSelectFile: (file: File) => void;
  onClearImage: () => void;
  onConvert: () => void;
  onSelectSamplePreset: (preset: SamplePreset) => void;
  onOpenSampleGlb: () => void;
}

export function UploadScreen({
  image,
  error,
  isLoadingSample,
  onSelectFile,
  onClearImage,
  onConvert,
  onSelectSamplePreset,
  onOpenSampleGlb,
}: UploadScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(file);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onSelectFile(file);
    // Reset so selecting the same file again still triggers onChange
    e.target.value = '';
  };

  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip px-4 pb-10 pt-20 sm:px-6">
      {/* Ambient studio radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 studio-dot-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-1/2 top-1/3 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/[0.08] blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[58%] top-[56%] h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/[0.07] blur-[110px]"
      />

      <div className="relative z-10 w-full max-w-[460px] animate-fade-in-up">
        {/* Crisp hero heading */}
        <div className="mb-7 text-center sm:mb-8">
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-tight text-white sm:text-[34px]">
            Bring any image into{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent">
              3D space
            </span>
          </h1>
          <p className="mx-auto mt-2.5 max-w-[34ch] text-sm leading-relaxed text-zinc-400">
            Upload a photo to preview depth and inspect an interactive, rotatable GLB model.
          </p>
        </div>

        {/* Hidden file input */}
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Upload image file"
        />

        {/* Upload card */}
        <div className="glass-panel rounded-3xl p-3 sm:p-4">
          {!image ? (
            <div
              role="button"
              tabIndex={0}
              onClick={openPicker}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openPicker();
                }
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`group relative flex min-h-[250px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-all duration-300 sm:min-h-[270px] ${
                isDragging
                  ? 'scale-[0.99] border-cyan-400/80 bg-cyan-400/[0.07]'
                  : 'border-white/[0.14] bg-white/[0.02] hover:border-cyan-300/40 hover:bg-white/[0.04]'
              }`}
            >
              <div
                className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border transition-all duration-300 ${
                  isDragging
                    ? 'scale-110 border-cyan-300/60 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/10 bg-zinc-900/90 text-zinc-300 group-hover:scale-105 group-hover:border-cyan-300/35 group-hover:text-cyan-200'
                }`}
              >
                {isDragging ? (
                  <ImagePlus className="h-6 w-6" />
                ) : (
                  <Upload className="h-6 w-6" />
                )}
              </div>

              <p className="text-[15px] font-medium text-zinc-100">
                {isDragging ? 'Drop image to load' : 'Tap to upload or drag & drop'}
              </p>
              <p className="mt-1.5 text-xs text-zinc-400">
                JPG, PNG, or WebP &middot; Up to 15 MB
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Live image preview stage */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative overflow-hidden rounded-2xl border bg-[#0c0c10] transition-colors ${
                  isDragging ? 'border-cyan-400/80' : 'border-white/[0.08]'
                }`}
              >
                <div className="flex aspect-[4/3] w-full items-center justify-center p-3">
                  <img
                    src={image.previewUrl}
                    alt={`Preview of ${image.name}`}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                  />
                </div>

                {/* Top-right quick actions */}
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openPicker}
                    className="glass-chip flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white"
                    title="Replace image"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearImage}
                    className="glass-chip flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition-colors hover:border-rose-400/30 hover:bg-rose-500/15 hover:text-rose-200"
                    title="Remove image"
                    aria-label="Remove image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Compact file metadata row */}
              <div className="flex items-center justify-between gap-3 px-1 text-xs text-zinc-400">
                <span className="truncate font-medium text-zinc-200">{image.name}</span>
                <span className="font-mono-tech shrink-0 text-[11px] text-zinc-400">
                  {image.width}×{image.height} &middot; {formatBytes(image.sizeBytes)}
                </span>
              </div>
            </div>
          )}

          {/* Error feedback */}
          {error && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary CTA */}
          <button
            type="button"
            onClick={onConvert}
            disabled={!image}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-400 text-sm font-semibold text-zinc-950 shadow-[0_10px_30px_-10px_rgba(34,211,238,0.5)] transition-all duration-200 hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:bg-none disabled:text-zinc-500 disabled:shadow-none"
          >
            <Sparkles className="h-4 w-4" />
            <span>Convert to 3D</span>
          </button>

          {/* Short helpful tip */}
          <p className="mt-3 text-center text-[11px] text-zinc-400/90">
            Best results: clear subject, plain background
          </p>
        </div>

        {/* One-tap demo presets so users can try instantly */}
        <div className="mt-5 flex flex-col items-center gap-2.5">
          <span className="text-[11px] font-medium uppercase tracking-widest text-zinc-500">
            Or try a sample
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isLoadingSample}
                onClick={() => onSelectSamplePreset(preset)}
                className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-all hover:border-cyan-300/30 hover:bg-cyan-400/[0.07] hover:text-cyan-100 active:scale-[0.97] disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={onOpenSampleGlb}
              className="flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/[0.08] px-3 py-1.5 text-xs font-medium text-indigo-200 transition-all hover:border-indigo-300/45 hover:bg-indigo-500/[0.15] active:scale-[0.97] disabled:opacity-50"
            >
              <Box className="h-3 w-3" />
              <span>Sample .GLB</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
