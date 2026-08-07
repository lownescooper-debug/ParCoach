// Par Coach Backend — Database Query Helpers
// Uses better-sqlite3 for direct SQLite access (production-ready).
// Fallback to team-db CLI when DB_PATH env var is not set (dev mode).

import Database from 'better-sqlite3';
import { execFileSync } from 'child_process';

const DB_PATH = process.env.DB_PATH || '';
const USE_TEAM_DB = !DB_PATH; // fallback to team-db CLI when no DB_PATH set

let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (!_db) {
    if (USE_TEAM_DB) throw new Error('DB_PATH not set');
    _db = new Database(DB_PATH);
    _db.pragma('journal_mode = WAL');
    _db.pragma('foreign_keys = ON');
  }
  return _db;
}

// ----- team-db CLI fallback (dev mode) -----
const TEAM_DB_CLI = 'team-db';
const TEAM_DB_FILE = '/home/team/.data/agent-team-740662b2.db';

function runTeamDbFallback(sql: string): any {
  try {
    const out = execFileSync(TEAM_DB_CLI, [sql], {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, TEAM_DB_PATH: TEAM_DB_FILE },
    });
    return JSON.parse(out.trim());
  } catch (err: any) {
    try {
      const errorOutput =
        err.stdout?.toString().trim() ||
        err.stderr?.toString().trim() ||
        err.message ||
        '{}';
      return JSON.parse(errorOutput);
    } catch {
      throw new Error(
        `Database query failed: ${err.message}\nSQL: ${sql.substring(0, 200)}`
      );
    }
  }
}

// ----- better-sqlite3 direct access (production) -----

function isSelect(sql: string): boolean {
  const trimmed = sql.trim().toUpperCase();
  return (
    trimmed.startsWith('SELECT') ||
    trimmed.startsWith('PRAGMA') ||
    trimmed.startsWith('WITH')
  );
}

function runDirect(sql: string): any {
  const db = getDb();
  try {
    if (isSelect(sql)) {
      return db.prepare(sql).all();
    } else {
      const result = db.prepare(sql).run();
      return { changes: result.changes, rowsAffected: result.changes };
    }
  } catch (err: any) {
    throw new Error(
      `Database query failed: ${err.message}\nSQL: ${sql.substring(0, 200)}`
    );
  }
}

function runDb(sql: string): any {
  if (USE_TEAM_DB) {
    return runTeamDbFallback(sql);
  }
  return runDirect(sql);
}

// ----- Public API (backward-compatible) -----

export function query(sql: string): any {
  return runDb(sql);
}

export function queryOne<T = Record<string, unknown>>(sql: string): T | null {
  const result = runDb(sql);
  if (Array.isArray(result)) {
    return result.length > 0 ? (result[0] as T) : null;
  }
  if (result.rows && result.columns) {
    if (!result.rows || result.rows.length === 0) return null;
    const row = result.rows[0];
    const obj: Record<string, unknown> = {};
    result.columns.forEach((col: string, i: number) => {
      obj[col] = row[i];
    });
    return obj as T;
  }
  return null;
}

export function queryAll<T = Record<string, unknown>>(sql: string): T[] {
  const result = runDb(sql);
  if (Array.isArray(result)) {
    return result as T[];
  }
  if (result.rows) {
    return result.rows.map((row: unknown[]) => {
      const obj: Record<string, unknown> = {};
      result.columns.forEach((col: string, i: number) => {
        obj[col] = row[i];
      });
      return obj as T;
    });
  }
  return [];
}

export function execute(sql: string): number {
  const result = runDb(sql);
  return result?.rowsAffected ?? result?.changes ?? result?.length ?? 0;
}

export function tableExists(tableName: string): boolean {
  const result = runDb(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='${tableName}'`
  );
  if (Array.isArray(result)) {
    return result.length > 0;
  }
  return (result.rows?.length ?? 0) > 0;
}
