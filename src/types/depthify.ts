export type AppStage = 'upload' | 'processing' | 'viewer';

export type ViewerBackground = 'dark' | 'studio' | 'grid';

export type LightingPreset = 'studio' | 'neon' | 'sunset';

export type MeshShape = 'plane' | 'sphere' | 'cylinder' | 'box' | 'torus' | 'cone';

export type ConversionProvider = 'mock-depth' | 'mock-sample' | 'meshy' | 'triposr';

export type ProcessingStepId = 'depth' | 'mesh' | 'texture';

export interface ProcessingProgress {
  stepId: ProcessingStepId;
  stageLabel: string;
  stageIndex: number; // 0, 1, 2
  totalStages: number;
  percent: number; // 0..100
}

export interface UploadedImageInfo {
  file: File;
  previewUrl: string;
  name: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

export interface ModelStats {
  vertices: number;
  triangles: number;
  fileSizeBytes: number;
  width?: number;
  height?: number;
}

export interface ConversionResult {
  modelUrl: string;
  modelBlob: Blob;
  filename: string;
  provider: ConversionProvider;
  providerLabel: string;
  stats: ModelStats;
  /** True when the objectUrl was created by this service and should be revoked on cleanup */
  shouldRevokeUrl: boolean;
  /** Original uploaded preview image for comparison */
  sourcePreviewUrl?: string;
}
