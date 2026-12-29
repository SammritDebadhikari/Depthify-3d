export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPTED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  }
  return value.toLocaleString();
}

export function toGlbFilename(sourceName: string): string {
  const base = sourceName
    .replace(/\.[^.]+$/, '')
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${base || 'depthify-model'}.glb`;
}

export function toStlFilename(sourceName: string): string {
  const base = sourceName
    .replace(/\.[^.]+$/, '')
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${base || 'depthify-model'}.stl`;
}

export function validateImageFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const extOk = ACCEPTED_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const typeOk = ACCEPTED_IMAGE_TYPES.includes(file.type);

  if (!typeOk && !extOk) {
    return 'Please upload a JPG, PNG, or WebP image.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `Image is too large (${formatBytes(file.size)}). Maximum size is 15 MB.`;
  }
  return null;
}

export function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not read image dimensions.'));
    img.src = url;
  });
}
