/**
 * Servidor mínimo do vigia (só o Node, sem framework).
 *
 * Endpoints:
 *   GET  /api/saude                 -> está vivo?
 *   GET  /api/conectores            -> estado honesto de cada fonte
 *   GET  /api/manifestacoes         -> lista o que já entrou
 *   GET  /api/problemas             -> reclamações parecidas agrupadas + sugestão
 *   GET  /api/alertas               -> problema novo/grave
 *   GET  /api/verificacoes          -> histórico das rondas do vigia
 *   POST /api/manifestacoes         -> adiciona digitando {content, source?, author?, date?, rating?}
 *   POST /api/import/planilha       -> CSV (texto), XLSX (base64 em {xlsxBase64}) ou {rows:[...]}
 *   POST /api/verificar-agora       -> roda uma ronda do vigia na hora
 */
import { createServer } from 'node:http';
import { groupProblems } from './classifier.mjs';
import { listAlerts, listManifestations, listRuns } from './db.mjs';
import { ingest } from './pipeline.mjs';
import { parseCsv, parseXlsx } from './importer.mjs';
import { connectorStatus } from './connectors.mjs';

const MAX_BODY = 15 * 1024 * 1024; // 15 MB

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Arquivo muito grande (limite de 15 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createApp({ db, scheduler }) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    try {
      if (req.method === 'OPTIONS') return sendJson(res, 200, { ok: true });

      if (req.method === 'GET' && path === '/api/saude') {
        return sendJson(res, 200, { ok: true, servico: 'vigia do Insight Agent' });
      }
      if (req.method === 'GET' && path === '/api/conectores') {
        return sendJson(res, 200, { conectores: connectorStatus() });
      }
      if (req.method === 'GET' && path === '/api/manifestacoes') {
        return sendJson(res, 200, { manifestacoes: listManifestations(db) });
      }
      if (req.method === 'GET' && path === '/api/problemas') {
        return sendJson(res, 200, { problemas: groupProblems(listManifestations(db)) });
      }
      if (req.method === 'GET' && path === '/api/alertas') {
        return sendJson(res, 200, { alertas: listAlerts(db) });
      }
      if (req.method === 'GET' && path === '/api/verificacoes') {
        return sendJson(res, 200, { verificacoes: listRuns(db) });
      }

      if (req.method === 'POST' && path === '/api/manifestacoes') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        if (!body.content || String(body.content).trim().length < 8) {
          return sendJson(res, 400, { erro: 'Mande o texto da reclamação em "content" (pelo menos 8 caracteres).' });
        }
        const outcome = ingest(db, [body], 'texto digitado');
        return sendJson(res, 201, outcome);
      }

      if (req.method === 'POST' && path === '/api/import/planilha') {
        const raw = await readBody(req);
        const contentType = req.headers['content-type'] ?? '';
        let rows;
        if (contentType.includes('application/json')) {
          const body = JSON.parse(raw.toString('utf8') || '{}');
          if (Array.isArray(body.rows)) rows = body.rows;
          else if (body.xlsxBase64) rows = await parseXlsx(Buffer.from(body.xlsxBase64, 'base64'));
          else if (typeof body.csv === 'string') rows = parseCsv(body.csv);
          else return sendJson(res, 400, { erro: 'Mande {rows:[...]}, {csv:"..."} ou {xlsxBase64:"..."}.' });
        } else {
          rows = parseCsv(raw.toString('utf8'));
        }
        const outcome = ingest(db, rows, 'planilha');
        return sendJson(res, 201, outcome);
      }

      if (req.method === 'POST' && path === '/api/verificar-agora') {
        if (!scheduler) return sendJson(res, 503, { erro: 'Vigia não configurado neste servidor.' });
        const outcome = await scheduler.runOnce();
        return sendJson(res, 200, outcome);
      }

      return sendJson(res, 404, { erro: `Não conheço esse endereço: ${req.method} ${path}` });
    } catch (err) {
      return sendJson(res, 400, { erro: String(err?.message ?? err) });
    }
  });
}
