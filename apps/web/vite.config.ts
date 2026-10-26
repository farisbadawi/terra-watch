import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const require = createRequire(import.meta.url);
const cesiumBuild = path.join(path.dirname(require.resolve('cesium/package.json')), 'Build/Cesium');

/** Cesium loads workers, assets, and third party code at runtime from this public path. */
const CESIUM_BASE = 'cesium';
const CESIUM_DIRS = ['Workers', 'ThirdParty', 'Assets', 'Widgets'];

const MIME: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
};

/** Serves Cesium's prebuilt static files in dev and copies them into the build output. */
function cesiumStatic(): Plugin {
  return {
    name: 'terra:cesium-static',
    configureServer(server) {
      server.middlewares.use(`/${CESIUM_BASE}`, (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
        const file = path.join(cesiumBuild, rel);
        const top = rel.split('/').filter(Boolean)[0] ?? '';
        if (!file.startsWith(cesiumBuild + path.sep) || !CESIUM_DIRS.includes(top)) return next();
        if (!existsSync(file) || statSync(file).isDirectory()) return next();
        res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      const out = path.join(options.dir ?? 'dist', CESIUM_BASE);
      for (const dir of CESIUM_DIRS)
        cpSync(path.join(cesiumBuild, dir), path.join(out, dir), { recursive: true });
    },
  };
}

export default defineConfig({
  envDir: '../..',
  define: {
    __CESIUM_BASE_URL__: JSON.stringify(`/${CESIUM_BASE}/`),
  },
  plugins: [react(), tailwindcss(), cesiumStatic()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  preview: {
    port: 4173,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
});
