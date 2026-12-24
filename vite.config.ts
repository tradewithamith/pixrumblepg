import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, 'assets');

const MIME_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

function serveAndCopyAssetsPlugin(): Plugin {
  return {
    name: 'serve-and-copy-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split('?')[0];
        if (!rawUrl || !rawUrl.startsWith('/assets/')) {
          return next();
        }
        const rel = decodeURIComponent(rawUrl.slice('/assets/'.length));
        const filePath = path.resolve(ASSETS_DIR, rel);
        if (!filePath.startsWith(ASSETS_DIR + path.sep)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        fs.stat(filePath, (err, stats) => {
          if (err || !stats.isFile()) {
            return next();
          }
          const ext = path.extname(filePath).toLowerCase();
          res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
          res.setHeader('Content-Length', String(stats.size));
          fs.createReadStream(filePath).pipe(res);
        });
      });
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist', 'assets');
      if (fs.existsSync(ASSETS_DIR)) {
        fs.cpSync(ASSETS_DIR, outDir, { recursive: true });
      }
      const bridgeConfigSrc = path.resolve(__dirname, 'playgama-bridge-config.json');
      const bridgeConfigDest = path.resolve(__dirname, 'dist', 'playgama-bridge-config.json');
      if (fs.existsSync(bridgeConfigSrc)) {
        fs.copyFileSync(bridgeConfigSrc, bridgeConfigDest);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serveAndCopyAssetsPlugin()],
  resolve: {
    alias: {
      '@pillowfort/web-kit/platform': path.resolve(__dirname, 'src/shims/pillowfort-platform.ts'),
      '@pillowfort/web-kit/audio': path.resolve(__dirname, 'src/shims/pillowfort-audio.ts'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
