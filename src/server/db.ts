import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Listing, Pricing, Snapshot } from '../core/models.js';

export type FetchLogEntry = {
  id: number;
  fetchedAt: string;
  status: 'ok' | 'error';
  listingCount: number;
  activeCount: number;
  error: string | null;
};

export class CatalogStore {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.init();
  }

  private init() {
    this.db.exec(`
      PRAGMA journal_mode = DELETE;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL DEFAULT 'toyota',
        fetched_at TEXT NOT NULL,
        pricing_json TEXT,
        warnings_json TEXT NOT NULL,
        listings_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS listing_history (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL DEFAULT 'toyota',
        first_seen TEXT NOT NULL,
        last_seen TEXT NOT NULL,
        ended_at TEXT
      );
      CREATE TABLE IF NOT EXISTS fetch_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fetched_at TEXT NOT NULL,
        status TEXT NOT NULL,
        listing_count INTEGER NOT NULL DEFAULT 0,
        active_count INTEGER NOT NULL DEFAULT 0,
        error TEXT
      );
    `);
  }

  saveSnapshot(snapshot: Snapshot): Snapshot {
    const now = snapshot.fetchedAt;
    const selectFirst = this.db.prepare('SELECT first_seen FROM listing_history WHERE id = ?');
    const upsertHistory = this.db.prepare(`
      INSERT INTO listing_history (id, provider, first_seen, last_seen, ended_at)
      VALUES (?, 'toyota', ?, ?, NULL)
      ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen, ended_at = NULL
    `);

    const currentIds = new Set<string>();
    const enrichedListings: Listing[] = snapshot.listings.map(l => {
      currentIds.add(l.id);
      const existing = selectFirst.get(l.id) as { first_seen?: string } | undefined;
      const firstSeen = existing?.first_seen ?? now;
      upsertHistory.run(l.id, firstSeen, now);
      return { ...l, firstSeen, lastSeen: now };
    });

    // Mark previously active listings not present in this snapshot as ended
    const allOpenHistory = this.db
      .prepare('SELECT id FROM listing_history WHERE ended_at IS NULL')
      .all() as { id: string }[];
    const markEnded = this.db.prepare('UPDATE listing_history SET ended_at = ? WHERE id = ?');
    for (const row of allOpenHistory) {
      if (!currentIds.has(row.id)) {
        markEnded.run(now, row.id);
      }
    }

    const enriched: Snapshot = { ...snapshot, listings: enrichedListings };
    this.db
      .prepare(`
        INSERT INTO snapshots (provider, fetched_at, pricing_json, warnings_json, listings_json)
        VALUES ('toyota', ?, ?, ?, ?)
      `)
      .run(
        enriched.fetchedAt,
        enriched.pricing ? JSON.stringify(enriched.pricing) : null,
        JSON.stringify(enriched.warnings),
        JSON.stringify(enriched.listings),
      );

    // Keep latest 30 snapshots to bound disk size
    this.db.exec(`
      DELETE FROM snapshots WHERE id NOT IN (
        SELECT id FROM snapshots ORDER BY id DESC LIMIT 30
      );
    `);

    const activeCount = enrichedListings.filter(l => !l.closed).length;
    this.logFetch(now, 'ok', enrichedListings.length, activeCount, null);
    return enriched;
  }

  logFetch(fetchedAt: string, status: 'ok' | 'error', listingCount: number, activeCount: number, error: string | null) {
    this.db
      .prepare(`
        INSERT INTO fetch_logs (fetched_at, status, listing_count, active_count, error)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(fetchedAt, status, listingCount, activeCount, error);
    this.db.exec(`
      DELETE FROM fetch_logs WHERE id NOT IN (
        SELECT id FROM fetch_logs ORDER BY id DESC LIMIT 50
      );
    `);
  }

  latestSnapshot(): Snapshot | null {
    const row = this.db
      .prepare('SELECT fetched_at, pricing_json, warnings_json, listings_json FROM snapshots ORDER BY id DESC LIMIT 1')
      .get() as
      | { fetched_at: string; pricing_json: string | null; warnings_json: string; listings_json: string }
      | undefined;
    if (!row) return null;
    try {
      return {
        fetchedAt: row.fetched_at,
        pricing: row.pricing_json ? (JSON.parse(row.pricing_json) as Pricing) : null,
        warnings: JSON.parse(row.warnings_json) as string[],
        listings: JSON.parse(row.listings_json) as Listing[],
      };
    } catch {
      return null;
    }
  }

  recentLogs(limit = 10): FetchLogEntry[] {
    const rows = this.db
      .prepare('SELECT id, fetched_at, status, listing_count, active_count, error FROM fetch_logs ORDER BY id DESC LIMIT ?')
      .all(limit) as {
      id: number;
      fetched_at: string;
      status: 'ok' | 'error';
      listing_count: number;
      active_count: number;
      error: string | null;
    }[];
    return rows.map(r => ({
      id: r.id,
      fetchedAt: r.fetched_at,
      status: r.status,
      listingCount: r.listing_count,
      activeCount: r.active_count,
      error: r.error,
    }));
  }

  close() {
    this.db.close();
  }
}
