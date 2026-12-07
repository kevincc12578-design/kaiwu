import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const browserCryptoShim = path.resolve(currentDir, 'src/lib/browser-crypto-shim.ts');

function browserNodeCryptoShimPlugin(): Plugin {
  return {
    name: 'kaiwu-browser-node-crypto-shim',
    enforce: 'pre',
    resolveId(source, _importer, options) {
      if (source === 'node:crypto' && !options?.ssr && !process.env['VITEST']) {
        return browserCryptoShim;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [browserNodeCryptoShimPlugin(), react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 4362,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
