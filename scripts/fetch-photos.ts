import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Photo } from '../src/core/models.js';

// Search queries for Wikimedia Commons (CC / Public Domain vehicle photographs)
const TARGET_MODELS: { id: string; label: string; query: string }[] = [
  { id: 'crown-crossover', label: 'クラウン クロスオーバー', query: 'Toyota Crown Crossover TZSH35 front' },
  { id: 'crown-sport', label: 'クラウン スポーツ', query: 'Toyota Crown Sport' },
  { id: 'crown-estate', label: 'クラウン エステート', query: 'Toyota Crown Signia OR Crown Estate front' },
  { id: 'crown-sedan', label: 'クラウン セダン', query: 'Toyota Crown Sedan AZSH32 front' },
  { id: 'crown', label: 'クラウン', query: 'Toyota Crown AZSH20 front' },
  { id: 'alphard', label: 'アルファード', query: 'Toyota Alphard 40 front' },
  { id: 'vellfire', label: 'ヴェルファイア', query: 'Toyota Vellfire 40 front' },
  { id: 'yaris', label: 'ヤリス', query: 'Toyota Yaris MXPH10 front' },
  { id: 'yaris-cross', label: 'ヤリス クロス', query: 'Toyota Yaris Cross MXPJ10 front' },
  { id: 'aqua', label: 'アクア', query: 'Toyota Aqua MXPK11 front' },
  { id: 'sienta', label: 'シエンタ', query: 'Toyota Sienta' },
  { id: 'corolla-touring', label: 'カローラ ツーリング', query: 'Toyota Corolla Touring' },
  { id: 'corolla-cross', label: 'カローラ クロス', query: 'Toyota Corolla Cross ZVG11 front' },
  { id: 'corolla-sport', label: 'カローラ スポーツ', query: 'Toyota Corolla Sport' },
  { id: 'corolla-fielder', label: 'カローラ フィールダー', query: 'Toyota Corolla Fielder NKE165 front' },
  { id: 'corolla', label: 'カローラ', query: 'Toyota Corolla Sedan ZWE211 front' },
  { id: 'prius', label: 'プリウス', query: 'Toyota Prius MXWH60 front' },
  { id: 'roomy', label: 'ルーミー', query: 'Toyota Roomy M900A front' },
  { id: 'noah', label: 'ノア', query: 'Toyota Noah 90 OR Toyota Noah' },
  { id: 'voxy', label: 'ヴォクシー', query: 'Toyota Voxy' },
  { id: 'probox', label: 'プロボックス', query: 'Toyota Probox' },
  { id: 'townace', label: 'タウンエース', query: 'Toyota TownAce Van S403M front' },
  { id: 'hiace', label: 'ハイエース', query: 'Toyota HiAce Van' },
  { id: 'rav4', label: 'RAV4', query: 'Toyota RAV4 XA50 front Japan' },
  { id: 'harrier', label: 'ハリアー', query: 'Toyota Harrier AXUH80 front' },
  { id: 'raize', label: 'ライズ', query: 'Toyota Raize A200A front' },
  { id: 'mira-es', label: 'ミライース', query: 'Daihatsu Mira e:S LA350S front' },
  { id: 'gr86', label: 'GR86', query: 'Toyota GR86 ZN8 front' },
  { id: 'bz4x', label: 'bZ4X', query: 'Toyota bZ4X XEAM10 front' },
];

const ALLOWED_LICENSES = /cc[\s-]?by|cc0|public domain|pd-/i;
const USER_AGENT = 'MichinoriVehiclePhotoFetcher/1.0 (https://localhost; educational/local travel app)';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

type CommonsPage = {
  title?: string;
  imageinfo?: {
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: {
      LicenseShortName?: { value?: string };
      LicenseUrl?: { value?: string };
      Artist?: { value?: string };
    };
  }[];
};

async function findCommonsPhoto(query: string): Promise<{
  thumbUrl: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  author: string;
} | null> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '6',
    prop: 'imageinfo',
    iiprop: 'url|mime|size|extmetadata',
    iiurlwidth: '800',
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { query?: { pages?: Record<string, CommonsPage> } };
  const pages = Object.values(data.query?.pages ?? {});

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info?.thumburl || !info.descriptionurl) continue;
    if (!info.mime || !/^image\/(jpeg|png|webp)$/.test(info.mime)) continue;
    if ((info.width ?? 0) < 600 || (info.height ?? 0) < 350) continue;
    // Prefer landscape car exterior photos
    if ((info.width ?? 0) <= (info.height ?? 0)) continue;
    const title = (page.title ?? '').toLowerCase();
    if (/interior|badge|logo|wheel|engine|emblem|rear|tail|crash|police|taxi/.test(title)) continue;

    const license = stripHtml(info.extmetadata?.LicenseShortName?.value ?? '');
    if (!ALLOWED_LICENSES.test(license)) continue;
    const licenseUrl = stripHtml(info.extmetadata?.LicenseUrl?.value ?? 'https://creativecommons.org/licenses/by-sa/4.0/');
    const author = stripHtml(info.extmetadata?.Artist?.value ?? 'Wikimedia Commons contributor') || 'Wikimedia Commons contributor';
    return {
      thumbUrl: info.thumburl,
      sourceUrl: info.descriptionurl,
      license,
      licenseUrl,
      author,
    };
  }
  return null;
}

function writeSilhouettes(outDir: string) {
  const baseStyle = `fill="none" stroke="#5b6660" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  const wrap = (label: string, bodyPath: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" role="img" aria-label="${label}のシルエット"><rect width="320" height="200" fill="#f1f1ec"/><g ${baseStyle}>${bodyPath}<circle cx="96" cy="138" r="18" fill="#f1f1ec"/><circle cx="224" cy="138" r="18" fill="#f1f1ec"/><line x1="36" y1="156" x2="284" y2="156" stroke="#c8cac2" stroke-width="1.5"/></g><text x="160" y="182" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#68706a">${label}（参考シルエット）</text></svg>`;

  const silhouettes: Record<string, string> = {
    'silhouette-sedan.svg': wrap('セダン', '<path d="M48 138h30m36 0h92m36 0h28v-22c0-7-6-13-16-15l-28-5-26-26c-6-6-15-9-26-9h-52c-12 0-21 5-28 14l-18 22-22 6c-7 2-10 7-10 14v21z"/>'),
    'silhouette-suv.svg': wrap('SUV', '<path d="M46 138h32m36 0h92m36 0h26v-32c0-10-8-18-18-20l-20-4-16-24c-5-7-13-11-24-11h-66c-11 0-19 5-24 14l-12 22-22 6c-8 2-12 8-12 16v33z"/>'),
    'silhouette-minivan.svg': wrap('ミニバン', '<path d="M48 138h30m36 0h92m36 0h24v-66c0-10-8-18-18-18h-122c-13 0-23 7-30 19l-14 26-18 6c-6 2-10 7-10 14v19z"/>'),
    'silhouette-compact.svg': wrap('コンパクトカー', '<path d="M58 138h20m36 0h92m36 0h18v-28c0-9-7-16-16-19l-18-5-16-22c-5-6-13-10-22-10h-46c-11 0-19 5-25 14l-14 22-18 6c-7 2-11 8-11 16v26z"/>'),
    'silhouette-wagon.svg': wrap('ステーションワゴン', '<path d="M46 138h32m36 0h92m36 0h28v-36c0-10-7-17-16-19l-10-16c-5-7-13-11-24-11h-74c-11 0-20 5-26 14l-16 22-22 6c-7 2-10 7-10 14v26z"/>'),
    'silhouette-van.svg': wrap('商用バン', '<path d="M48 138h30m36 0h92m36 0h28v-74c0-8-6-14-14-14h-138c-10 0-18 6-22 16l-10 28-14 8c-5 3-8 8-8 14v22z"/>'),
    'silhouette-default.svg': wrap('車両', '<path d="M52 138h26m36 0h92m36 0h22v-26c0-9-7-15-16-17l-24-5-22-24c-5-6-14-9-24-9h-52c-11 0-20 5-26 14l-16 22-20 6c-7 2-10 7-10 14v25z"/>'),
  };
  for (const [file, svg] of Object.entries(silhouettes)) {
    writeFileSync(resolve(outDir, file), svg, 'utf-8');
  }
}

async function main() {
  const outDir = resolve(process.cwd(), 'public/vehicles');
  const dataDir = resolve(process.cwd(), 'data');
  mkdirSync(outDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeSilhouettes(outDir);

  const obtained = new Date().toISOString().slice(0, 10);
  const catalog: Record<string, Photo[]> = {};

  for (const target of TARGET_MODELS) {
    try {
      const found = await findCommonsPhoto(target.query);
      if (!found) {
        console.log(`[photos] No CC photo matched for ${target.id}`);
        continue;
      }
      const imgRes = await fetch(found.thumbUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(15_000),
      });
      if (!imgRes.ok) {
        console.log(`[photos] Download HTTP ${imgRes.status} for ${target.id}`);
        continue;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const ext = found.thumbUrl.toLowerCase().includes('.png') ? 'png' : 'jpg';
      const filename = `${target.id}.${ext}`;
      writeFileSync(resolve(outDir, filename), buf);

      catalog[target.id] = [
        {
          url: `/vehicles/${filename}`,
          source: found.sourceUrl,
          license: found.license,
          licenseUrl: found.licenseUrl,
          author: found.author,
          takenFor: `${target.label}（代表画像・実車と年式・色・グレードが異なる場合があります）`,
          kind: 'exterior',
          obtained,
          modification: 'Wikimedia Commons 800pxサムネイルをローカルキャッシュとして利用',
        },
      ];
      console.log(`[photos] Saved ${filename} (${found.license} by ${found.author.slice(0, 30)})`);
      await new Promise(r => setTimeout(r, 250));
    } catch (err) {
      console.log(`[photos] Error for ${target.id}:`, err instanceof Error ? err.message : String(err));
    }
  }

  writeFileSync(resolve(dataDir, 'photos.json'), JSON.stringify(catalog, null, 2), 'utf-8');
  console.log(`[photos] Wrote data/photos.json with ${Object.keys(catalog).length} models.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
