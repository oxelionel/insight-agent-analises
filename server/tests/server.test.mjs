import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, listAlerts, listManifestations } from '../src/db.mjs';
import { ingest } from '../src/pipeline.mjs';
import { parseCsv, parseXlsx } from '../src/importer.mjs';
import { connectorStatus } from '../src/connectors.mjs';
import { createScheduler } from '../src/scheduler.mjs';
import { createApp } from '../src/app.mjs';

const CSV = [
  'texto;data;fonte;autor;nota',
  '"Fiquei horas esperando e ninguém respondeu no chat.";08/12/2026;Google;Maria S.;1',
  '"Demora demais para responder no WhatsApp, visualizam e nada.";09/12/2026;Instagram;João P.;2',
  '"Estou esperando retorno há três dias, sem resposta nenhuma.";10/12/2026;Reclame Aqui;Ana R.;1',
  '"O técnico foi pontual e resolveu tudo, recomendo.";11/12/2026;Google;Teresa H.;5',
  '"Fiquei horas esperando e ninguém respondeu no chat.";08/12/2026;Google;Maria S.;1',
  '"";11/12/2026;Google;Sem texto;1',
].join('\n');

test('importa CSV, classifica, tira duplicada e agrupa parecidas', () => {
  const db = openDb(':memory:');
  const rows = parseCsv(CSV);
  assert.equal(rows.length, 6);
  const outcome = ingest(db, rows, 'planilha de teste');
  assert.equal(outcome.added, 4);
  assert.equal(outcome.duplicates, 1);
  assert.equal(outcome.ignored.length, 1);
  const demora = outcome.problems.find((p) => p.id === 'p-demora-atendimento');
  assert.ok(demora, 'problema de demora agrupado');
  assert.equal(demora.count, 3);
  assert.ok(demora.suggestion.length > 10);
  // problema novo com 3 manifestações gera alerta
  assert.ok(listAlerts(db).some((a) => a.kind === 'problema_novo'));
  // importar de novo não duplica nada
  const again = ingest(db, rows, 'planilha de teste');
  assert.equal(again.added, 0);
  assert.equal(listManifestations(db).length, 4);
});

test('importa XLSX de verdade', async () => {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['comentario', 'data', 'fonte', 'autor', 'nota'],
    ['O aplicativo trava toda vez que tento agendar.', '2026-12-08', 'TikTok', 'Lucas T.', 2],
    ['Erro ao fazer login no app, não carrega.', '2026-12-09', 'Google', 'Beatriz N.', 2],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, 'Reclamacoes');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const rows = await parseXlsx(buffer);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].source, 'tiktok');
  const db = openDb(':memory:');
  const outcome = ingest(db, rows, 'xlsx de teste');
  assert.equal(outcome.added, 2);
  assert.ok(outcome.problems.some((p) => p.id === 'p-app-instabilidade'));
});

test('conectores mostram o estado honesto (nenhum finge coletar)', () => {
  const status = connectorStatus({});
  const byId = Object.fromEntries(status.map((c) => [c.id, c]));
  assert.equal(byId.google.enabled, false);
  assert.match(byId.google.missing, /aprovação|autorizar/i);
  assert.equal(byId.instagram.enabled, false);
  assert.equal(byId.reclame_aqui.status, 'api_paga');
  assert.equal(byId.tiktok.status, 'sem_api_oficial');
  assert.equal(byId.demonstracao.enabled, false);
  assert.equal(connectorStatus({ DEMO_SOURCE: '1' }).find((c) => c.id === 'demonstracao').enabled, true);
});

test('vigia roda a ronda: fonte simulada entra, fontes reais ficam desligadas', async () => {
  const db = openDb(':memory:');
  const connectors = [
    { id: 'google', label: 'Google', status: 'aguardando_aprovacao', missing: 'aprovação', enabled: false, fetchNew: async () => ({ items: [], note: '' }) },
    {
      id: 'demonstracao', label: 'Demonstração (simulada)', status: 'demonstracao', missing: '', enabled: true,
      fetchNew: async () => ({
        items: [
          { content: '[demonstração] Fiquei horas esperando e ninguém respondeu.', source: 'manual', author: 'Demo 1', rating: 1 },
          { content: '[demonstração] Demora demais, sem resposta no chat.', source: 'manual', author: 'Demo 2', rating: 2 },
        ],
        note: 'simulado',
      }),
    },
  ];
  const scheduler = createScheduler({ db, connectors, intervalMs: 1000, logger: { log() {}, error() {} } });
  const first = await scheduler.runOnce();
  assert.equal(first.results.find((r) => r.connector === 'google').status, 'desligado');
  assert.equal(first.results.find((r) => r.connector === 'demonstracao').added, 2);
  // segunda ronda: a mesma fonte simulada não duplica
  const second = await scheduler.runOnce();
  assert.equal(second.results.find((r) => r.connector === 'demonstracao').added, 0);
  assert.equal(listManifestations(db).length, 2);
});

test('API HTTP: importar planilha, listar problemas e estado dos conectores', async () => {
  const db = openDb(':memory:');
  const scheduler = createScheduler({ db, connectors: [], intervalMs: 1000, logger: { log() {}, error() {} } });
  const server = createApp({ db, scheduler });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { 'content-type': 'application/json', 'x-insight-client': '1' };
  try {
    // Sem login, dado nenhum sai
    assert.equal((await fetch(`${base}/api/problemas`)).status, 401);

    const cadastro = await fetch(`${base}/api/auth/cadastro`, {
      method: 'POST', headers,
      body: JSON.stringify({ companyName: 'Empresa Teste', name: 'Pessoa Teste', email: 'teste@empresa.local', password: 'senha-de-teste-1' }),
    });
    assert.equal(cadastro.status, 201);
    const cookie = cadastro.headers.get('set-cookie').split(';')[0];
    const auth = { ...headers, cookie };

    const imported = await fetch(`${base}/api/import/planilha`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ csv: CSV }),
    }).then((r) => r.json());
    assert.equal(imported.added, 4);

    const typed = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ content: 'Ninguém atende o telefone, já liguei cinco vezes.', source: 'google', author: 'Carlos M.', rating: 2 }),
    }).then((r) => r.json());
    assert.equal(typed.added, 1);

    const { problemas } = await fetch(`${base}/api/problemas`, { headers: { cookie } }).then((r) => r.json());
    assert.ok(problemas.some((p) => p.id === 'p-demora-atendimento' && p.count === 4));

    const { conectores } = await fetch(`${base}/api/conectores`).then((r) => r.json());
    assert.ok(conectores.every((c) => c.id === 'demonstracao' || c.enabled === false));
  } finally {
    server.close();
  }
});
