/**
 * Banco de dados do vigia: um arquivo SQLite só (o "caderninho").
 * Usa o SQLite que já vem dentro do Node (node:sqlite) — sem instalar nada.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(path = process.env.DB_PATH || 'data/insight.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS manifestations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL DEFAULT 'manual',
      author TEXT NOT NULL DEFAULT 'Cliente',
      date TEXT NOT NULL,
      content TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      type TEXT NOT NULL,
      priority TEXT NOT NULL,
      rating INTEGER,
      link TEXT,
      dedupe_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      read INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      connector TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      found INTEGER NOT NULL DEFAULT 0,
      added INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'rodando',
      detail TEXT NOT NULL DEFAULT ''
    );
  `);
  return db;
}

export function listManifestations(db, { limit = 500 } = {}) {
  return db.prepare('SELECT * FROM manifestations ORDER BY date DESC, id DESC LIMIT ?').all(limit);
}

export function listAlerts(db, { limit = 50 } = {}) {
  return db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT ?').all(limit);
}

export function listRuns(db, { limit = 20 } = {}) {
  return db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT ?').all(limit);
}
