import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const SOURCE_DIR = new URL('../../blender/exports/rooms/', import.meta.url);
const PUBLIC_DIR = 'academy-assets/rooms/';
const ASSET_NAME = /^[a-z0-9-]+\.(glb|lightmap\.webp)$/;

/**
 * Makes the exported academy modules available to the web app without a second copy in the repository: served from
 * `blender/exports/rooms` in development and copied into `dist` by the build. Inactive when VITE_ASSET_BASE_URL points
 * to object storage / a CDN.
 */
export function academyAssets(): Plugin {
  let external = false;
  return {
    name: 'itla-academy-assets',
    configResolved(config) {
      external = Boolean(config.env.VITE_ASSET_BASE_URL);
    },
    configureServer(server) {
      server.middlewares.use(`/${PUBLIC_DIR.slice(0, -1)}`, (req, res, next) => {
        const name = (req.url ?? '').split('?')[0]!.slice(1);
        if (!ASSET_NAME.test(name)) return next();
        const file = fileURLToPath(new URL(name, SOURCE_DIR));
        stat(file)
          .then(async (info) => {
            const etag = `"${info.size}-${Math.round(info.mtimeMs)}"`;
            res.setHeader('ETag', etag);
            res.setHeader('Cache-Control', 'no-cache');
            if (req.headers['if-none-match'] === etag) {
              res.statusCode = 304;
              res.end();
              return;
            }
            res.setHeader('Content-Type', name.endsWith('.glb') ? 'model/gltf-binary' : 'image/webp');
            res.end(await readFile(file));
          })
          .catch(() => {
            res.statusCode = 404;
            res.end();
          });
      });
    },
    async generateBundle() {
      if (external) return;
      for (const name of await readdir(SOURCE_DIR)) {
        if (!ASSET_NAME.test(name)) continue;
        const source = await readFile(new URL(name, SOURCE_DIR));
        this.emitFile({ type: 'asset', fileName: PUBLIC_DIR + name, source });
      }
    },
  };
}
