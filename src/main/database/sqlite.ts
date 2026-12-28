import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

let SQL: SqlJsStatic | null = null;
let dbInstance: Database | null = null;
let dbFilePath = '';

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;

  if (!SQL) {
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });
  }

  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  dbFilePath = path.join(userDataDir, 'clipverse.db');

  if (fs.existsSync(dbFilePath)) {
    const fileBuffer = fs.readFileSync(dbFilePath);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS download_history (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      platform TEXT NOT NULL,
      mode TEXT NOT NULL,
      quality TEXT NOT NULL,
      timestamps TEXT,
      output_path TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL,
      error TEXT,
      request_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_history_created_at ON download_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_platform ON download_history(platform);
  `);

  persistDatabase();
  return dbInstance;
}

export function getDatabase(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function persistDatabase(): void {
  if (!dbInstance || !dbFilePath) return;
  const data = dbInstance.export();
  const buffer = Buffer.from(data);
  const tmpPath = `${dbFilePath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, dbFilePath);
}

export function closeDatabase(): void {
  if (dbInstance) {
    persistDatabase();
    dbInstance.close();
    dbInstance = null;
  }
}
