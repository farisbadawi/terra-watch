/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CESIUM_ION_TOKEN?: string;
  readonly VITE_API_BASE?: string;
  readonly VITE_ESRI_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
