/**
 * Login e sessões do Insight Agent.
 *
 * - Senha guardada só como hash forte (scrypt, que já vem no Node),
 *   com sal aleatório por usuário. A senha em si nunca é guardada.
 * - Sessão: token aleatório no cookie (httpOnly); no banco fica só o
 *   hash do token, com prazo de validade.
 * - Tentativas de login erradas são contadas; depois do limite, o
 *   e-mail fica bloqueado por um tempo (configurável por ambiente).
 */
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const SESSION_COOKIE = 'insight_sessao';
export const DEMO_EMAIL = 'demo@insightagent.local';
export const DEMO_PASSWORD = 'Demo@2026';
export const DEMO_COMPANY_NAME = 'NovaVia Serviços (demonstração)';

const sessionDays = () => Math.max(1, Number(process.env.SESSION_DAYS || 7));
export const maxLoginAttempts = () => Math.max(1, Number(process.env.LOGIN_MAX_ATTEMPTS || 5));
export const loginLockMs = () => Math.max(1000, Number(process.env.LOGIN_LOCK_MS || 15 * 60 * 1000));

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, n, r, p, salt, hash] = String(stored ?? '').split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const candidate = scryptSync(String(password), salt, 64, { N: Number(n), r: Number(r), p: Number(p) });
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex');

export function createSession(db, userId) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + sessionDays() * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash(token), userId, expiresAt.toISOString());
  return { token, expiresAt };
}

export function sessionCookie(token, expiresAt, req) {
  const secure = process.env.COOKIE_SECURE === '1' || req?.headers?.['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expiresAt.toUTCString()}`,
    `Max-Age=${Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(req) {
  const secure = process.env.COOKIE_SECURE === '1' || req?.headers?.['x-forwarded-proto'] === 'https';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

/** Devolve { user, company } da sessão válida, ou null. */
export function userFromRequest(db, req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id AS user_id, u.name, u.email, u.role, u.is_demo, u.company_id,
           c.name AS company_name, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN companies c ON c.id = u.company_id
    WHERE s.token_hash = ?
  `).get(tokenHash(token));
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
    return null;
  }
  return {
    user: { id: row.user_id, name: row.name, email: row.email, role: row.role, isDemo: Boolean(row.is_demo) },
    company: { id: row.company_id, name: row.company_name },
  };
}

export function destroySession(db, req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
}

/** Bloqueio por tentativas: devolve ms restantes de bloqueio (0 = livre). */
export function loginLockRemainingMs(db, email) {
  const row = db.prepare('SELECT locked_until FROM login_attempts WHERE email = ?').get(email);
  if (!row?.locked_until) return 0;
  return Math.max(0, new Date(row.locked_until).getTime() - Date.now());
}

export function registerLoginFailure(db, email) {
  const now = new Date();
  const row = db.prepare('SELECT failures, locked_until FROM login_attempts WHERE email = ?').get(email);
  const stillLocked = row?.locked_until && new Date(row.locked_until) > now;
  const failures = (stillLocked ? row.failures : row?.failures ?? 0) + 1;
  const lockedUntil = failures >= maxLoginAttempts() ? new Date(now.getTime() + loginLockMs()).toISOString() : null;
  db.prepare(`
    INSERT INTO login_attempts (email, failures, locked_until, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at
  `).run(email, lockedUntil ? 0 : failures, lockedUntil, now.toISOString());
  return { failures, lockedUntil };
}

export function clearLoginFailures(db, email) {
  db.prepare('DELETE FROM login_attempts WHERE email = ?').run(email);
}

/**
 * Conta de demonstração para recrutador testar sem cadastro.
 * É uma empresa separada, com dados fictícios, e passa pelas mesmas
 * regras de isolamento das outras. Criada uma vez; se já existir, não mexe.
 */
export function ensureDemoAccount(db) {
  const existing = db.prepare('SELECT id, company_id FROM users WHERE email = ?').get(DEMO_EMAIL);
  if (existing) return existing;
  const company = db.prepare('INSERT INTO companies (name) VALUES (?)').run(DEMO_COMPANY_NAME);
  const companyId = Number(company.lastInsertRowid);
  const user = db.prepare(
    'INSERT INTO users (company_id, name, email, password_hash, role, is_demo) VALUES (?, ?, ?, ?, ?, 1)',
  ).run(companyId, 'Conta de demonstração', DEMO_EMAIL, hashPassword(DEMO_PASSWORD), 'admin');
  const userId = Number(user.lastInsertRowid);
  db.prepare('INSERT INTO audit_log (company_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
    .run(companyId, userId, 'conta_demo_criada', 'Conta de demonstração criada automaticamente (dados fictícios).');
  return { id: userId, company_id: companyId };
}
