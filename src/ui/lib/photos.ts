import type { Listing, Photo } from '../../core/models.js';
import { resolveAssetUrl } from './client-api.js';

const BODY_SILHOUETTE: Record<string, string> = {
  セダン: '/vehicles/silhouette-sedan.svg',
  SUV: '/vehicles/silhouette-suv.svg',
  ミニバン: '/vehicles/silhouette-minivan.svg',
  コンパクトカー: '/vehicles/silhouette-compact.svg',
  ステーションワゴン: '/vehicles/silhouette-wagon.svg',
  商用車: '/vehicles/silhouette-van.svg',
  スポーツカー: '/vehicles/silhouette-sedan.svg',
};

export function fallbackSilhouetteFor(body: string | null): string {
  return resolveAssetUrl((body && BODY_SILHOUETTE[body]) || '/vehicles/silhouette-default.svg');
}

export function primaryPhotoFor(
  listing: Pick<Listing, 'vehicle' | 'series' | 'body' | 'label'>,
  photos: Record<string, Photo[]>,
): { url: string; photo: Photo | null; isSilhouette: boolean; alt: string } {
  const exact = photos[listing.vehicle]?.[0];
  if (exact) {
    return {
      url: resolveAssetUrl(exact.url),
      photo: exact,
      isSilhouette: false,
      alt: `${listing.label}の外観（代表画像）`,
    };
  }
  const bySeries = photos[listing.series]?.[0];
  if (bySeries) {
    return {
      url: resolveAssetUrl(bySeries.url),
      photo: bySeries,
      isSilhouette: false,
      alt: `${listing.label}のシリーズ代表画像`,
    };
  }
  return {
    url: fallbackSilhouetteFor(listing.body),
    photo: null,
    isSilhouette: true,
    alt: `${listing.label}（参考シルエット）`,
  };
}
