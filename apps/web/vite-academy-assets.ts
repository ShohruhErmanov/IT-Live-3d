import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const SOURCE_DIR = new URL('../../blender/exports/web/', import.meta.url);
const PUBLIC_DIR = 'academy-assets/';
const ASSET_NAME = /^(desktop|mobile)\/(textures\/[A-Za-z0-9_]+\.webp|[a-z0-9-]+\.(glb|lightmap\.webp))$/;

/**
 * Makes the academy files written by `pnpm academy:web` available to the web app without a second copy in the
 * repository: served from `blender/exports/web` in development and copied into `dist` by the build, below a folder
 * named after the asset version. Inactive when VITE_ASSET_BASE_URL points to object storage / a CDN.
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
        const [, , ...path] = (req.url ?? '').split('?')[0]!.split('/');
        const name = path.join('/');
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
            res.setHeader('Content-Length', info.size);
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
      const manifest = JSON.parse(await readFile(new URL('manifest.json', SOURCE_DIR), 'utf8')) as {
        version: string;
      };
      for (const entry of await readdir(SOURCE_DIR, { recursive: true })) {
        const name = entry.replaceAll('\\', '/');
        if (!ASSET_NAME.test(name)) continue;
        const source = await readFile(new URL(name, SOURCE_DIR));
        this.emitFile({ type: 'asset', fileName: `${PUBLIC_DIR}${manifest.version}/${name}`, source });
      }
    },
  };
}
