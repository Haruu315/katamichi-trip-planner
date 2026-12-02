import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Photo } from '../core/models.js';

export type PhotoCatalog = Record<string, Photo[]>;

export function loadPhotoCatalog(dataDir = resolve(process.cwd(), 'data')): PhotoCatalog {
  const filePath = resolve(dataDir, 'photos.json');
  if (!existsSync(filePath)) return {};
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf-8')) as PhotoCatalog;
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}
