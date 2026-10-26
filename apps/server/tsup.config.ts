import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  splitting: false,
  // The shared package ships TypeScript source, so bundle it into the server output.
  noExternal: ['@terra/shared'],
});
