/**
 * Banco de dados do vigia: um arquivo SQLite só (o "caderninho").
 * Usa o SQLite que já vem dentro do Node (node:sqlite) — sem instalar nada.
 *
 * Separação por empresa: toda tabela de dados tem company_id e toda
 * consulta das rotas filtra por ele. Uma empresa nunca enxerga a outra.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

function addColumnIfMissing(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

export function openDb(path = process.env.DB_PATH || 'data/insight.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS login_attempts (
      email TEXT PRIMARY KEY,
      failures INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      user_id INTEGER,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS app_state (
      company_id INTEGER PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS manifestations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER,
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
      company_id INTEGER,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      read INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER,
      connector TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      found INTEGER NOT NULL DEFAULT 0,
      added INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'rodando',
      detail TEXT NOT NULL DEFAULT ''
    );
  `);
  // Bancos criados antes do login não têm company_id: acrescenta sem apagar nada.
  addColumnIfMissing(db, 'manifestations', 'company_id', 'INTEGER');
  addColumnIfMissing(db, 'alerts', 'company_id', 'INTEGER');
  addColumnIfMissing(db, 'runs', 'company_id', 'INTEGER');
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_manifestations_company ON manifestations(company_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_alerts_company ON alerts(company_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_company ON audit_log(company_id, id DESC);
  `);
  return db;
}

export function audit(db, companyId, userId, action, detail = '') {
  db.prepare('INSERT INTO audit_log (company_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
    .run(companyId, userId ?? null, action, String(detail).slice(0, 500));
}

export function listManifestations(db, { limit = 500, companyId = undefined } = {}) {
  if (companyId === undefined) {
    return db.prepare('SELECT * FROM manifestations ORDER BY date DESC, id DESC LIMIT ?').all(limit);
  }
  return db.prepare('SELECT * FROM manifestations WHERE company_id = ? ORDER BY date DESC, id DESC LIMIT ?')
    .all(companyId, limit);
}

export function listAlerts(db, { limit = 50, companyId = undefined } = {}) {
  if (companyId === undefined) return db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT ?').all(limit);
  return db.prepare('SELECT * FROM alerts WHERE company_id = ? ORDER BY id DESC LIMIT ?').all(companyId, limit);
}

export function listRuns(db, { limit = 20, companyId = undefined } = {}) {
  if (companyId === undefined) return db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT ?').all(limit);
  return db.prepare('SELECT * FROM runs WHERE company_id = ? ORDER BY id DESC LIMIT ?').all(companyId, limit);
}

/**
 * Retenção (LGPD): apaga manifestações com data mais antiga que X dias.
 * Com companyId, só daquela empresa; sem, de todas (rotina do servidor).
 * Devolve quantas foram apagadas.
 */
export function applyRetention(db, days, companyId = undefined) {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const cutoff = new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const result = companyId === undefined
    ? db.prepare('DELETE FROM manifestations WHERE date < ?').run(cutoff)
    : db.prepare('DELETE FROM manifestations WHERE company_id = ? AND date < ?').run(companyId, cutoff);
  return Number(result.changes);
}
