/**
 * Servidor do Insight Agent (só o Node, sem framework): vigia + login +
 * separação por empresa.
 *
 * Regras de segurança:
 * - Toda rota de dados exige login (cookie de sessão httpOnly) e filtra
 *   pela empresa do usuário. Sem login: 401. Dado de outra empresa: 404.
 * - Escritas exigem o cabeçalho X-Insight-Client (proteção contra CSRF)
 *   e origem permitida.
 * - Nenhum endpoint guarda imagem de print: só o texto já conferido.
 *   Campos de imagem e textos "data:image/..." são recusados.
 * - Cabeçalhos de segurança em todas as respostas.
 *
 * Rotas públicas: GET /api/saude, GET /api/conectores,
 *   POST /api/auth/cadastro, POST /api/auth/login.
 * Rotas com login: /api/auth/eu, /api/auth/sair, /api/manifestacoes
 *   (GET/POST/PATCH/DELETE), /api/problemas, /api/alertas,
 *   /api/verificacoes, /api/import/planilha, /api/verificar-agora,
 *   /api/estado (GET/PUT — dados da tela da empresa),
 *   /api/exportar, /api/auditoria, /api/privacidade/retencao,
 *   DELETE /api/conta.
 * Também serve a tela pronta (pasta dist/) quando ela existe, para o
 * produto rodar num endereço só.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupProblems, classify } from './classifier.mjs';
import { applyRetention, audit, listAlerts, listManifestations, listRuns } from './db.mjs';
import { ingest, dedupeKey } from './pipeline.mjs';
import { parseCsv, parseXlsx } from './importer.mjs';
import { connectorStatus } from './connectors.mjs';
import {
  clearLoginFailures, clearSessionCookie, createSession, destroySession, ensureDemoAccount,
  hashPassword, loginLockRemainingMs, registerLoginFailure, sessionCookie, userFromRequest,
  verifyPassword,
} from './auth.mjs';

const MAX_BODY = 15 * 1024 * 1024; // 15 MB
const SOURCES = ['reclame_aqui', 'instagram', 'tiktok', 'facebook', 'google', 'youtube', 'noticias', 'site_concorrente', 'app_store', 'forum', 'interna', 'manual'];
const IMAGE_FIELDS = ['image', 'imagem', 'print', 'foto', 'photo', 'dataurl', 'data_url', 'base64', 'arquivo'];

function securityHeaders() {
  return {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'content-security-policy':
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; " +
      "img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; " +
      "font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  };
}

function allowedOrigins() {
  const extra = String(process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return new Set([
    'http://localhost:5173', 'http://127.0.0.1:5173',
    'http://localhost:4173', 'http://127.0.0.1:4173',
    'http://localhost:8787', 'http://127.0.0.1:8787',
    ...extra,
  ]);
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins().has(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type, x-insight-client',
    vary: 'Origin',
  };
}

function sendJson(req, res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...securityHeaders(), ...corsHeaders(req), ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Arquivo muito grande (limite de 15 MB).'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = (await readBody(req)).toString('utf8');
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('formato');
    return parsed;
  } catch {
    throw Object.assign(new Error('Corpo da requisição não é um JSON válido.'), { status: 400 });
  }
}

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

function cleanText(value, { field, min = 0, max = 5000, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw bad(`Campo "${field}" é obrigatório.`);
    return undefined;
  }
  if (typeof value !== 'string') throw bad(`Campo "${field}" deve ser texto.`);
  const text = value.trim();
  if (text.length < min) throw bad(`Campo "${field}" precisa de pelo menos ${min} caracteres.`);
  if (text.length > max) throw bad(`Campo "${field}" é longo demais (máximo ${max} caracteres).`);
  return text;
}

/** Recusa imagem em qualquer nível: print nunca é guardado, só o texto conferido. */
function rejectImages(value, path = '') {
  if (typeof value === 'string') {
    if (/^\s*data:image\//i.test(value)) {
      throw bad('Imagem não é guardada neste sistema. Mande só o texto conferido do print.');
    }
    return;
  }
  if (Array.isArray(value)) { value.forEach((v, i) => rejectImages(v, `${path}[${i}]`)); return; }
  if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (IMAGE_FIELDS.includes(key.toLowerCase()) && v) {
        throw bad('Imagem não é guardada neste sistema. Mande só o texto conferido do print.');
      }
      rejectImages(v, `${path}.${key}`);
    }
  }
}

function validateManifestationInput(body, { partial = false } = {}) {
  rejectImages(body);
  const out = {};
  if (!partial || body.content !== undefined) {
    out.content = cleanText(body.content, { field: 'content', min: 8, max: 10000, required: true });
  }
  if (body.source !== undefined) {
    if (!SOURCES.includes(body.source)) throw bad(`Fonte desconhecida: ${String(body.source).slice(0, 40)}`);
    out.source = body.source;
  }
  if (body.author !== undefined) out.author = cleanText(body.author, { field: 'author', max: 200 }) || 'Cliente';
  if (body.company !== undefined) out.company = cleanText(body.company, { field: 'company', max: 200 }) ?? '';
  if (body.date !== undefined) {
    const date = cleanText(body.date, { field: 'date', max: 10 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw bad('Data deve estar no formato AAAA-MM-DD.');
    out.date = date;
  }
  if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw bad('Nota deve ser um número inteiro de 1 a 5.');
    out.rating = rating;
  }
  if (body.link !== undefined && body.link) {
    const link = cleanText(body.link, { field: 'link', max: 2000 });
    if (!/^https?:\/\//i.test(link)) throw bad('Link deve começar com http:// ou https://');
    out.link = link;
  }
  return out;
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Espelha as manifestações da tela (app_state) na tabela manifestations da
 * empresa, para exportação, problemas e alertas enxergarem os mesmos dados.
 * Só desta empresa: apaga e reinsere filtrando por company_id.
 */
function syncManifestationsFromState(db, companyId, manifestations) {
  if (!Array.isArray(manifestations)) return;
  const rows = manifestations.slice(0, 10000);
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM manifestations WHERE company_id = ?').run(companyId);
    const insert = db.prepare(`
      INSERT OR IGNORE INTO manifestations
        (company_id, source, author, date, content, company, category, sentiment, type, priority, rating, link, dedupe_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    rows.forEach((m, i) => {
      const content = String(m?.content ?? '').trim().slice(0, 10000);
      if (content.length < 8) return;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(m.date ?? '')) ? m.date : new Date().toISOString().slice(0, 10);
      const author = String(m.author ?? 'Cliente').slice(0, 200) || 'Cliente';
      const source = SOURCES.includes(m.source) ? m.source : 'manual';
      insert.run(
        companyId, source, author, date, content, String(m.company ?? '').slice(0, 200),
        String(m.category ?? 'atendimento').slice(0, 40), String(m.sentiment ?? 'neutro').slice(0, 20),
        String(m.type ?? 'neutro').slice(0, 20), String(m.priority ?? 'media').slice(0, 20),
        null, typeof m.link === 'string' && /^https?:\/\//i.test(m.link) ? m.link.slice(0, 2000) : null,
        `${companyId}|tela|${m.id ?? i}|${dedupeKey(content, date, author)}`,
      );
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.gz': 'application/gzip',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, path, staticDir) {
  if (!staticDir || !existsSync(join(staticDir, 'index.html'))) return false;
  const rel = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, '');
  let file = resolve(join(staticDir, rel === '/' || rel === '.' ? 'index.html' : rel));
  if (!file.startsWith(resolve(staticDir))) return false;
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(rel)) return false; // arquivo que não existe: 404 de verdade
    file = join(staticDir, 'index.html'); // rota da tela (SPA)
  }
  const body = readFileSync(file);
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=86400',
    ...securityHeaders(),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

export function createApp({ db, scheduler, staticDir } = {}) {
  ensureDemoAccount(db);
  const distDir = staticDir ?? process.env.STATIC_DIR
    ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    try {
      if (req.method === 'OPTIONS') return sendJson(req, res, 200, { ok: true });

      // Tela pronta (quando o build existe) — tudo que não é /api/
      if ((req.method === 'GET' || req.method === 'HEAD') && !path.startsWith('/api/')) {
        if (serveStatic(req, res, path, distDir)) return;
        return sendJson(req, res, 404, { erro: 'Tela não encontrada. Rode "npm run build" ou use "npm run dev".' });
      }

      // Escritas: origem permitida + cabeçalho próprio (anti-CSRF)
      if (!['GET', 'HEAD'].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin && !allowedOrigins().has(origin) && new URL(origin).host !== req.headers.host) {
          return sendJson(req, res, 403, { erro: 'Origem não permitida.' });
        }
        if (req.headers['x-insight-client'] !== '1') {
          return sendJson(req, res, 403, { erro: 'Requisição recusada: cabeçalho X-Insight-Client ausente.' });
        }
      }

      // ---- Rotas públicas ----
      if (req.method === 'GET' && path === '/api/saude') {
        return sendJson(req, res, 200, { ok: true, servico: 'Insight Agent (vigia + login por empresa)' });
      }
      if (req.method === 'GET' && path === '/api/conectores') {
        return sendJson(req, res, 200, { conectores: connectorStatus() });
      }

      if (req.method === 'POST' && path === '/api/auth/cadastro') {
        const body = await readJson(req);
        rejectImages(body);
        const companyName = cleanText(body.companyName, { field: 'companyName', min: 2, max: 200, required: true });
        const name = cleanText(body.name, { field: 'name', min: 2, max: 200, required: true });
        const email = cleanText(body.email, { field: 'email', max: 200, required: true }).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('E-mail inválido.');
        const password = typeof body.password === 'string' ? body.password : '';
        if (password.length < 8 || password.length > 200) throw bad('A senha precisa ter pelo menos 8 caracteres.');
        if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
          return sendJson(req, res, 409, { erro: 'Já existe uma conta com esse e-mail. Faça login.' });
        }
        const companyId = Number(db.prepare('INSERT INTO companies (name) VALUES (?)').run(companyName).lastInsertRowid);
        const userId = Number(db.prepare(
          'INSERT INTO users (company_id, name, email, password_hash) VALUES (?, ?, ?, ?)',
        ).run(companyId, name, email, hashPassword(password)).lastInsertRowid);
        audit(db, companyId, userId, 'cadastro', `Empresa "${companyName}" cadastrada por ${email}.`);
        const { token, expiresAt } = createSession(db, userId);
        return sendJson(req, res, 201,
          { user: { id: userId, name, email, role: 'admin', isDemo: false }, company: { id: companyId, name: companyName } },
          { 'set-cookie': sessionCookie(token, expiresAt, req) });
      }

      if (req.method === 'POST' && path === '/api/auth/login') {
        const body = await readJson(req);
        const email = cleanText(body.email, { field: 'email', max: 200, required: true }).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        if (!password || password.length > 200) throw bad('Informe a senha.');
        const lockedMs = loginLockRemainingMs(db, email);
        if (lockedMs > 0) {
          return sendJson(req, res, 429, {
            erro: `Muitas tentativas erradas. Tente de novo em ${Math.ceil(lockedMs / 60000)} minuto(s).`,
          });
        }
        const row = db.prepare(`
          SELECT u.*, c.name AS company_name FROM users u JOIN companies c ON c.id = u.company_id WHERE u.email = ?
        `).get(email);
        if (!row || !verifyPassword(password, row.password_hash)) {
          const { lockedUntil } = registerLoginFailure(db, email);
          if (row) audit(db, row.company_id, row.id, 'login_falhou', `Tentativa de login com senha errada (${email}).`);
          return sendJson(req, res, lockedUntil ? 429 : 401, {
            erro: lockedUntil
              ? 'Muitas tentativas erradas. Conta bloqueada temporariamente; tente mais tarde.'
              : 'E-mail ou senha incorretos.',
          });
        }
        clearLoginFailures(db, email);
        audit(db, row.company_id, row.id, 'login', `${email} entrou.`);
        const { token, expiresAt } = createSession(db, row.id);
        return sendJson(req, res, 200,
          {
            user: { id: row.id, name: row.name, email: row.email, role: row.role, isDemo: Boolean(row.is_demo) },
            company: { id: row.company_id, name: row.company_name },
          },
          { 'set-cookie': sessionCookie(token, expiresAt, req) });
      }

      // ---- Daqui para baixo: exige login ----
      const auth = userFromRequest(db, req);
      if (!auth) return sendJson(req, res, 401, { erro: 'Faça login para continuar.' });
      const { user, company } = auth;

      if (req.method === 'GET' && path === '/api/auth/eu') {
        return sendJson(req, res, 200, { user, company });
      }
      if (req.method === 'POST' && path === '/api/auth/sair') {
        destroySession(db, req);
        audit(db, company.id, user.id, 'logout', `${user.email} saiu.`);
        return sendJson(req, res, 200, { ok: true }, { 'set-cookie': clearSessionCookie(req) });
      }

      if (req.method === 'GET' && path === '/api/manifestacoes') {
        return sendJson(req, res, 200, { manifestacoes: listManifestations(db, { companyId: company.id, limit: 10000 }) });
      }
      if (req.method === 'POST' && path === '/api/manifestacoes') {
        const input = validateManifestationInput(await readJson(req));
        const outcome = ingest(db, [{ ...input, company: input.company ?? company.name }], 'texto digitado', company.id);
        audit(db, company.id, user.id, 'manifestacao_criada', `Manifestação adicionada via texto (${outcome.added} nova).`);
        return sendJson(req, res, 201, outcome);
      }
      const manifestationMatch = path.match(/^\/api\/manifestacoes\/(\d+)$/);
      if (manifestationMatch && req.method === 'PATCH') {
        const id = Number(manifestationMatch[1]);
        const existing = db.prepare('SELECT * FROM manifestations WHERE id = ? AND company_id = ?').get(id, company.id);
        if (!existing) return sendJson(req, res, 404, { erro: 'Manifestação não encontrada.' });
        const input = validateManifestationInput(await readJson(req), { partial: true });
        const merged = { ...existing, ...input };
        const c = classify({ content: merged.content, source: merged.source, rating: merged.rating });
        db.prepare(`
          UPDATE manifestations SET content = ?, source = ?, author = ?, date = ?, rating = ?, link = ?,
            category = ?, sentiment = ?, type = ?, priority = ? WHERE id = ? AND company_id = ?
        `).run(merged.content, merged.source, merged.author, merged.date, merged.rating ?? null,
          merged.link ?? null, c.category, c.sentiment, c.type, c.priority, id, company.id);
        audit(db, company.id, user.id, 'manifestacao_editada', `Manifestação ${id} editada.`);
        return sendJson(req, res, 200, { manifestacao: db.prepare('SELECT * FROM manifestations WHERE id = ?').get(id) });
      }
      if (manifestationMatch && req.method === 'DELETE') {
        const id = Number(manifestationMatch[1]);
        const result = db.prepare('DELETE FROM manifestations WHERE id = ? AND company_id = ?').run(id, company.id);
        if (Number(result.changes) === 0) return sendJson(req, res, 404, { erro: 'Manifestação não encontrada.' });
        audit(db, company.id, user.id, 'manifestacao_apagada', `Manifestação ${id} apagada.`);
        return sendJson(req, res, 200, { ok: true });
      }

      if (req.method === 'GET' && path === '/api/problemas') {
        return sendJson(req, res, 200, {
          problemas: groupProblems(listManifestations(db, { companyId: company.id, limit: 10000 })),
        });
      }
      if (req.method === 'GET' && path === '/api/alertas') {
        return sendJson(req, res, 200, { alertas: listAlerts(db, { companyId: company.id }) });
      }
      if (req.method === 'GET' && path === '/api/verificacoes') {
        return sendJson(req, res, 200, { verificacoes: listRuns(db, { companyId: company.id }) });
      }
      if (req.method === 'GET' && path === '/api/auditoria') {
        const registros = db.prepare(`
          SELECT a.id, a.action, a.detail, a.created_at, u.email AS user_email
          FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
          WHERE a.company_id = ? ORDER BY a.id DESC LIMIT 200
        `).all(company.id);
        return sendJson(req, res, 200, { registros });
      }

      if (req.method === 'POST' && path === '/api/import/planilha') {
        const raw = await readBody(req);
        const contentType = req.headers['content-type'] ?? '';
        let rows;
        if (contentType.includes('application/json')) {
          let body;
          try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch { throw bad('JSON inválido.'); }
          rejectImages(body);
          if (Array.isArray(body.rows)) {
            if (body.rows.length > 10000) throw bad('Planilha grande demais (máximo 10.000 linhas por vez).');
            rows = body.rows.map((r) => validateManifestationInput(r ?? {}));
          } else if (typeof body.xlsxBase64 === 'string') {
            rows = await parseXlsx(Buffer.from(body.xlsxBase64, 'base64'));
          } else if (typeof body.csv === 'string') {
            if (/data:image\//i.test(body.csv)) throw bad('Imagem não é guardada neste sistema.');
            rows = parseCsv(body.csv);
          } else throw bad('Mande {rows:[...]}, {csv:"..."} ou {xlsxBase64:"..."}.');
        } else {
          rows = parseCsv(raw.toString('utf8'));
        }
        const outcome = ingest(db, rows, 'planilha', company.id);
        audit(db, company.id, user.id, 'importacao_planilha',
          `Planilha importada: ${outcome.added} nova(s), ${outcome.duplicates} duplicada(s).`);
        return sendJson(req, res, 201, outcome);
      }

      if (req.method === 'POST' && path === '/api/verificar-agora') {
        if (!scheduler) return sendJson(req, res, 503, { erro: 'Vigia não configurado neste servidor.' });
        const outcome = await scheduler.runOnce(company.id);
        audit(db, company.id, user.id, 'verificacao_manual', 'Ronda do vigia rodada manualmente.');
        return sendJson(req, res, 200, outcome);
      }

      // Dados da tela da empresa (empresa, concorrentes, planos etc.)
      if (req.method === 'GET' && path === '/api/estado') {
        const row = db.prepare('SELECT data_json, updated_at FROM app_state WHERE company_id = ?').get(company.id);
        return sendJson(req, res, 200, { estado: row ? JSON.parse(row.data_json) : null, atualizadoEm: row?.updated_at ?? null });
      }
      if (req.method === 'PUT' && path === '/api/estado') {
        const body = await readJson(req);
        rejectImages(body);
        const estado = body.estado;
        if (!estado || typeof estado !== 'object' || estado.version !== 1 || !Array.isArray(estado.manifestations)) {
          throw bad('Estado inválido: esperado o objeto de dados da tela (version 1).');
        }
        if (estado.manifestations.length > 10000) throw bad('Manifestações demais (máximo 10.000).');
        db.prepare(`
          INSERT INTO app_state (company_id, data_json, updated_at) VALUES (?, ?, datetime('now'))
          ON CONFLICT(company_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
        `).run(company.id, JSON.stringify(estado));
        syncManifestationsFromState(db, company.id, estado.manifestations);
        return sendJson(req, res, 200, { ok: true });
      }

      // LGPD: exportar tudo da empresa
      if (req.method === 'GET' && path === '/api/exportar') {
        const formato = url.searchParams.get('formato') ?? 'json';
        const manifestacoes = listManifestations(db, { companyId: company.id, limit: 10000 });
        audit(db, company.id, user.id, 'exportacao', `Dados da empresa exportados (${formato}).`);
        if (formato === 'csv') {
          const header = 'data;fonte;autor;empresa;categoria;sentimento;tipo;prioridade;nota;texto';
          const lines = manifestacoes.map((m) => [m.date, m.source, m.author, m.company, m.category,
            m.sentiment, m.type, m.priority, m.rating ?? '', m.content].map(csvEscape).join(';'));
          res.writeHead(200, {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="insight-agent-manifestacoes.csv"',
            ...securityHeaders(), ...corsHeaders(req),
          });
          return res.end(`\uFEFF${header}\n${lines.join('\n')}`);
        }
        if (formato !== 'json') throw bad('Formato deve ser "json" ou "csv".');
        const estadoRow = db.prepare('SELECT data_json FROM app_state WHERE company_id = ?').get(company.id);
        return sendJson(req, res, 200, {
          exportadoEm: new Date().toISOString(),
          empresa: company,
          usuario: user,
          manifestacoes,
          alertas: listAlerts(db, { companyId: company.id, limit: 1000 }),
          auditoria: db.prepare('SELECT action, detail, created_at FROM audit_log WHERE company_id = ? ORDER BY id').all(company.id),
          estadoDaTela: estadoRow ? JSON.parse(estadoRow.data_json) : null,
        }, { 'content-disposition': 'attachment; filename="insight-agent-exportacao.json"' });
      }

      // LGPD: retenção configurável pela própria empresa
      if (req.method === 'POST' && path === '/api/privacidade/retencao') {
        const body = await readJson(req);
        const dias = Number(body.dias);
        if (!Number.isInteger(dias) || dias < 1 || dias > 3650) throw bad('Informe "dias" entre 1 e 3650.');
        const apagadas = applyRetention(db, dias, company.id);
        audit(db, company.id, user.id, 'retencao_aplicada',
          `Retenção de ${dias} dia(s) aplicada: ${apagadas} manifestação(ões) antiga(s) apagada(s).`);
        return sendJson(req, res, 200, { ok: true, dias, apagadas });
      }

      // LGPD: apagar conta e todos os dados da empresa
      if (req.method === 'DELETE' && path === '/api/conta') {
        const body = await readJson(req);
        if (user.isDemo) {
          return sendJson(req, res, 403, {
            erro: 'A conta de demonstração não pode ser apagada (ela é recriada para o próximo visitante). Crie sua conta para testar a exclusão.',
          });
        }
        if (body.confirmacao !== 'APAGAR') throw bad('Para apagar, mande {"confirmacao":"APAGAR","password":"sua senha"}.');
        const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
        if (!verifyPassword(String(body.password ?? ''), row.password_hash)) {
          return sendJson(req, res, 401, { erro: 'Senha incorreta. Nada foi apagado.' });
        }
        db.exec('BEGIN');
        try {
          db.prepare('DELETE FROM manifestations WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM alerts WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM runs WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM audit_log WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM app_state WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE company_id = ?)').run(company.id);
          db.prepare('DELETE FROM users WHERE company_id = ?').run(company.id);
          db.prepare('DELETE FROM companies WHERE id = ?').run(company.id);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        return sendJson(req, res, 200, { ok: true, apagado: true }, { 'set-cookie': clearSessionCookie(req) });
      }

      return sendJson(req, res, 404, { erro: `Não conheço esse endereço: ${req.method} ${path}` });
    } catch (err) {
      return sendJson(req, res, err.status ?? 400, { erro: String(err?.message ?? err) });
    }
  });
}
