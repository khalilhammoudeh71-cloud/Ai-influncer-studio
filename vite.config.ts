import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import react from "@vitejs/plugin-react";
import { defineConfig, Plugin } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Host the decoder locally so uploaded video never needs to leave the browser.
const visionRoot = ['node_modules', 'src/node_modules']
  .map(dir => path.join(__dirname, dir, '@mediapipe/tasks-vision/wasm'))
  .find(dir => fs.existsSync(dir));
if (!visionRoot) throw Error('Install @mediapipe/tasks-vision before building.');
fs.cpSync(visionRoot, path.join(__dirname, 'public/skin/runtime'), {recursive:true});
// The classic tracking worker uses importScripts to load the WASM runtime.
fs.copyFileSync(path.join(visionRoot, '..', 'vision_bundle.mjs'), path.join(__dirname, 'public/skin/runtime/vision_bundle.mjs'));

function servePublicStaticAssets(): Plugin {
  return {
    name: 'serve-public-static-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();
        const urlPath = req.url.split('?')[0];
        if (
          urlPath.startsWith('/uploads/') ||
          urlPath.startsWith('/examples/') ||
          urlPath.startsWith('/wardrobe/') ||
          urlPath.startsWith('/demo/')
        ) {
          const publicPath = path.join(__dirname, 'public', urlPath);
          const serverPublicPath = path.join(__dirname, 'server', 'public', urlPath);
          const finalPath = fs.existsSync(publicPath) ? publicPath : (fs.existsSync(serverPublicPath) ? serverPublicPath : null);

          if (finalPath && fs.statSync(finalPath).isFile()) {
            const ext = path.extname(finalPath).toLowerCase();
            const mimeMap: Record<string, string> = {
              '.png': 'image/png',
              '.jpg': 'image/jpeg',
              '.jpeg': 'image/jpeg',
              '.webp': 'image/webp',
              '.gif': 'image/gif',
              '.svg': 'image/svg+xml',
              '.mp3': 'audio/mpeg',
              '.mp4': 'video/mp4',
              '.wav': 'audio/wav',
              '.json': 'application/json',
            };
            res.writeHead(200, {
              'Content-Type': mimeMap[ext] || 'application/octet-stream',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=86400',
            });
            fs.createReadStream(finalPath).pipe(res);
            return;
          }
        }
        next();
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  publicDir: path.resolve(__dirname, 'public'),
  plugins: [
    react(),
    servePublicStaticAssets(),
  ],
  css: {
    postcss: './postcss.config.js',
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['localhost', '127.0.0.1', '.localhost'],
    cors: true,
    proxy: {
      '/api': {
        target: process.env.VOICE_PILOT_APP_ORIGIN || 'http://127.0.0.1:3001',
        changeOrigin: true,
        secure: Boolean(process.env.VOICE_PILOT_APP_ORIGIN),
        ws: true,
      },
      '/agent': {
        target: process.env.VOICE_PILOT_APP_ORIGIN || 'http://127.0.0.1:3001',
        changeOrigin: true,
        secure: Boolean(process.env.VOICE_PILOT_APP_ORIGIN),
        ws: true,
      },
    },
    watch: {
      ignored: [
        '**/node_modules/**',
        '**/.replit_integration_files/**',
        '**/server/**',
        '**/.git/**',
        '**/.cache/**',
        '**/.local/**',
        '**/personas_store.json',
        '**/*.json',
        '**/uploads/**',
        '**/*.mp3',
        '**/*.mp4',
        '**/*.wav',
        '**/*.png',
        '**/*.jpg',
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
}));

// Serve the scoring runtime from this origin, including on offline-capable builds.
const ortDir = ['node_modules', 'src/node_modules']
  .map(dir => path.join(__dirname, dir, 'onnxruntime-web/dist'))
  .find(dir => fs.existsSync(dir));
if (!ortDir) throw Error('Install onnxruntime-web before building.');
for (const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']) {
  fs.copyFileSync(path.join(ortDir,file), path.join(__dirname,'public/likeness',file));
}
