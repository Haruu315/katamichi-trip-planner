import 'dotenv/config';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { CatalogStore } from './db.js';
import { CatalogService } from './toyota-fetcher.js';

const isDev = process.argv.includes('--dev');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const dbPath = resolve(process.cwd(), process.env.DATABASE_PATH || '.runtime/catalog.sqlite');
const enabled = process.env.TOYOTA_ENABLED !== 'false';
const refreshHours = Math.max(1, Number(process.env.REFRESH_HOURS || 6));

const store = new CatalogStore(dbPath);
const catalogService = new CatalogService(store, { enabled, refreshHours });

async function main() {
  const staticDir = isDev ? undefined : resolve(process.cwd(), 'dist/web');
  const app = createApp(catalogService, { staticDir });

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Schedule polite periodic refresh in the background
  if (enabled) {
    catalogService.getCatalog(false).catch(() => {});
    const timer = setInterval(() => {
      catalogService.getCatalog(false).catch(() => {});
    }, refreshHours * 60 * 60 * 1000);
    timer.unref();
  }

  app.listen(port, host, () => {
    console.log(`[michinori] listening on http://${host}:${port} (${isDev ? 'dev' : 'prod'})`);
  });
}

main().catch(err => {
  console.error('[michinori] startup failed:', err);
  process.exit(1);
});
