/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_IMAGE_TO_3D_PROVIDER?: string;
  readonly VITE_IMAGE_TO_3D_API_URL?: string;
  readonly VITE_IMAGE_TO_3D_API_KEY?: string;
  readonly VITE_TRIPOSR_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
