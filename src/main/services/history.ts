import { HistoryEntry, Platform } from '../../shared/types';
import { getDatabase, persistDatabase } from '../database/sqlite';

export class HistoryService {
  add(entry: HistoryEntry): void {
    const db = getDatabase();
    db.run(
      `INSERT OR REPLACE INTO download_history
        (id, title, url, platform, mode, quality, timestamps, output_path, created_at, status, error, request_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.title,
        entry.url,
        entry.platform,
        entry.mode,
        entry.quality,
        entry.timestamps,
        entry.outputPath,
        entry.createdAt,
        entry.status,
        entry.error,
        entry.requestJson,
      ]
    );
    persistDatabase();
  }

  platforms(): string[] {
    const [result] = getDatabase().exec(
      'SELECT DISTINCT platform COLLATE NOCASE FROM download_history ORDER BY platform COLLATE NOCASE'
    );
    return result?.values.map(([platform]) => String(platform)) ?? [];
  }

  list(filter?: { search?: string; platform?: Platform | 'all' }): HistoryEntry[] {
    const db = getDatabase();
    const conditions: string[] = [];
    const params: (string | number | null)[] = [];

    if (filter?.platform && filter.platform !== 'all') {
      conditions.push('platform = ? COLLATE NOCASE');
      params.push(filter.platform);
    }

    if (filter?.search && filter.search.trim()) {
      const q = `%${filter.search.trim()}%`;
      conditions.push('(title LIKE ? OR url LIKE ? OR output_path LIKE ?)');
      params.push(q, q, q);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT id, title, url, platform, mode, quality, timestamps, output_path, created_at, status, error, request_json
                 FROM download_history ${where}
                 ORDER BY created_at DESC
                 LIMIT 500`;

    const stmt = db.prepare(sql);
    stmt.bind(params);

    const results: HistoryEntry[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push({
        id: String(row.id),
        title: String(row.title),
        url: String(row.url),
        platform: String(row.platform) as Platform,
        mode: String(row.mode) as 'clips' | 'full',
        quality: String(row.quality),
        timestamps: row.timestamps ? String(row.timestamps) : null,
        outputPath: String(row.output_path),
        createdAt: String(row.created_at),
        status: String(row.status) as 'completed' | 'failed' | 'cancelled',
        error: row.error ? String(row.error) : null,
        requestJson: row.request_json ? String(row.request_json) : null,
      });
    }
    stmt.free();
    return results;
  }

  deleteEntry(id: string): void {
    const db = getDatabase();
    db.run('DELETE FROM download_history WHERE id = ?', [id]);
    persistDatabase();
  }

  clearAll(): void {
    const db = getDatabase();
    db.run('DELETE FROM download_history');
    persistDatabase();
  }
}
