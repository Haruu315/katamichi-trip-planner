import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CatalogStore } from '../src/server/db.js';
import { fetchToyotaLiveSnapshot } from '../src/server/toyota-fetcher.js';

async function main() {
  const dbPath = resolve(process.cwd(), process.env.DATABASE_PATH || '.runtime/catalog.sqlite');
  const saveFixture = process.argv.includes('--save-fixture');
  const store = new CatalogStore(dbPath);

  console.log('[refresh] Fetching Toyota Katamichi GO! official listings and return shop lists...');
  const snapshot = await fetchToyotaLiveSnapshot({
    onMainHtml: html => {
      if (saveFixture) {
        const dir = resolve(process.cwd(), 'tests/fixtures');
        mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, 'toyota-main-sample.html'), html, 'utf-8');
        console.log('[refresh] Saved main HTML fixture to tests/fixtures/toyota-main-sample.html');
      }
    },
  });

  const saved = store.saveSnapshot(snapshot);
  const openCount = saved.listings.filter(l => !l.closed).length;
  const closedCount = saved.listings.length - openCount;
  console.log(
    `[refresh] Done! Total=${saved.listings.length}, Open=${openCount}, Closed=${closedCount}, Warnings=${saved.warnings.length}`,
  );
  if (saved.warnings.length > 0) {
    console.log('[refresh] Warnings:', saved.warnings);
  }
  store.close();
}

main().catch(err => {
  console.error('[refresh] Failed:', err);
  process.exit(1);
});
