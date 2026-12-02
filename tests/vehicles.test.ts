import { describe, expect, it } from 'vitest';
import type { Listing, Photo } from '../src/core/models.js';
import { attributes, matchesVehicle, normalizeVehicle } from '../src/core/vehicles.js';
import { primaryPhotoFor } from '../src/ui/lib/photos.js';

describe('Vehicle Normalization, Series Search & Photo Fallback', () => {
  it('normalizes Crown series variations accurately', () => {
    expect(normalizeVehicle('クラウンクロスオーバー')).toMatchObject({ vehicle: 'crown-crossover', series: 'crown', luxury: true });
    expect(normalizeVehicle('CROWN CROSSOVER')).toMatchObject({ vehicle: 'crown-crossover', series: 'crown' });
    expect(normalizeVehicle('クラウン クロスオーバーHV')).toMatchObject({ vehicle: 'crown-crossover', series: 'crown' });
    expect(normalizeVehicle('クラウンスポーツ')).toMatchObject({ vehicle: 'crown-sport', series: 'crown', body: 'SUV' });
    expect(normalizeVehicle('クラウンエステート')).toMatchObject({ vehicle: 'crown-estate', series: 'crown', body: 'ステーションワゴン' });
    expect(normalizeVehicle('クラウンセダン')).toMatchObject({ vehicle: 'crown-sedan', series: 'crown', body: 'セダン' });
    expect(normalizeVehicle('クラウンアスリート')).toMatchObject({ vehicle: 'crown-legacy', series: 'crown' });
    expect(normalizeVehicle('クラウンHV')).toMatchObject({ vehicle: 'crown', series: 'crown' });
  });

  it('supports both series search and exact model search', () => {
    const crossover = { vehicle: 'crown-crossover', series: 'crown' } as Listing;
    const sport = { vehicle: 'crown-sport', series: 'crown' } as Listing;
    const yaris = { vehicle: 'yaris', series: 'yaris-family' } as Listing;

    expect(matchesVehicle(crossover, 'series:crown')).toBe(true);
    expect(matchesVehicle(sport, 'series:crown')).toBe(true);
    expect(matchesVehicle(yaris, 'series:crown')).toBe(false);
    expect(matchesVehicle(crossover, 'crown-crossover')).toBe(true);
    expect(matchesVehicle(sport, 'crown-crossover')).toBe(false);
  });

  it('extracts vehicle attributes without over-assuming missing values', () => {
    const a = attributes('ヤリスHV', '禁煙 5人乗り A/T 4WD スタッドレスタイヤ ETC付 免許取得3年以上');
    expect(a.power).toBe('HEV');
    expect(a.seats).toBe(5);
    expect(a.transmission).toBe('AT');
    expect(a.drivetrain).toBe('4WD');
    expect(a.winter).toBe(true);
    expect(a.etc).toBe(true);
    expect(a.licenseYears).toBe(3);

    const b = attributes('シエンタ', '禁煙 ノーマルタイヤ');
    expect(b.winter).toBe(false);
    expect(b.seats).toBeNull();
    expect(b.drivetrain).toBeNull();
  });

  it('selects representative photo when available and falls back to body silhouette when missing', () => {
    const photos: Record<string, Photo[]> = {
      'crown-crossover': [
        {
          url: '/vehicles/crown-crossover.jpg',
          source: 'https://commons.wikimedia.org/wiki/File:example.jpg',
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
          author: 'Author',
          takenFor: 'クラウン クロスオーバー（代表画像）',
          kind: 'exterior',
          obtained: '2026-12-01',
          modification: 'thumb',
        },
      ],
    };

    const hit = primaryPhotoFor({ vehicle: 'crown-crossover', series: 'crown', body: 'セダン', label: 'クラウン クロスオーバー' }, photos);
    expect(hit.isSilhouette).toBe(false);
    expect(hit.url).toBe('/vehicles/crown-crossover.jpg');
    expect(hit.alt).toContain('代表画像');

    const miss = primaryPhotoFor({ vehicle: 'unknown-suv', series: 'unknown-suv', body: 'SUV', label: '未登録SUV' }, photos);
    expect(miss.isSilhouette).toBe(true);
    expect(miss.url).toBe('/vehicles/silhouette-suv.svg');
  });
});
