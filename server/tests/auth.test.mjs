import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.mjs';
import { createApp } from '../src/app.mjs';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../src/auth.mjs';

async function startServer() {
  const db = openDb(':memory:');
  const server = createApp({ db, scheduler: null, staticDir: '/nao-existe' });
  await new Promise((resolve) => server.listen(0, resolve));
  return { db, server, base: `http://127.0.0.1:${server.address().port}` };
}

const writeHeaders = (cookie) => ({
  'content-type': 'application/json',
  'x-insight-client': '1',
  ...(cookie ? { cookie } : {}),
});

async function register(base, companyName, email, password = 'senha-forte-123') {
  const res = await fetch(`${base}/api/auth/cadastro`, {
    method: 'POST',
    headers: writeHeaders(),
    body: JSON.stringify({ companyName, name: `Responsável ${companyName}`, email, password }),
  });
  assert.equal(res.status, 201, await res.clone().text());
  return { cookie: res.headers.get('set-cookie').split(';')[0], body: await res.json(), setCookie: res.headers.get('set-cookie') };
}

async function addManifestation(base, cookie, content) {
  const res = await fetch(`${base}/api/manifestacoes`, {
    method: 'POST', headers: writeHeaders(cookie),
    body: JSON.stringify({ content, source: 'google', author: 'Cliente', rating: 1 }),
  });
  assert.equal(res.status, 201, await res.clone().text());
  return res.json();
}

test('isolamento: empresa A não lê, não altera e não apaga dado da empresa B; sem login é 401', async () => {
  const { server, base } = await startServer();
  try {
    const a = await register(base, 'Empresa A', 'a@empresa.local');
    const b = await register(base, 'Empresa B', 'b@empresa.local');
    await addManifestation(base, b.cookie, 'Reclamação secreta da empresa B, ninguém respondeu.');

    // A lista só o que é dela (nada)
    const listaA = await fetch(`${base}/api/manifestacoes`, { headers: { cookie: a.cookie } }).then((r) => r.json());
    assert.equal(listaA.manifestacoes.length, 0);
    const listaB = await fetch(`${base}/api/manifestacoes`, { headers: { cookie: b.cookie } }).then((r) => r.json());
    assert.equal(listaB.manifestacoes.length, 1);
    const idB = listaB.manifestacoes[0].id;

    // A não altera nem apaga a manifestação de B (404, como se não existisse)
    const patch = await fetch(`${base}/api/manifestacoes/${idB}`, {
      method: 'PATCH', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ content: 'Texto adulterado pela empresa A aqui.' }),
    });
    assert.equal(patch.status, 404);
    const del = await fetch(`${base}/api/manifestacoes/${idB}`, {
      method: 'DELETE', headers: writeHeaders(a.cookie),
    });
    assert.equal(del.status, 404);

    // Estado da tela, problemas, exportação e auditoria também são separados
    await fetch(`${base}/api/estado`, {
      method: 'PUT', headers: writeHeaders(b.cookie),
      body: JSON.stringify({ estado: { version: 1, manifestations: [{ id: 'x1', content: 'Dado da tela da empresa B aqui.', source: 'manual', author: 'Cliente', date: '2026-12-01', company: 'Empresa B' }] } }),
    });
    const estadoA = await fetch(`${base}/api/estado`, { headers: { cookie: a.cookie } }).then((r) => r.json());
    assert.equal(estadoA.estado, null);
    const exportA = await fetch(`${base}/api/exportar`, { headers: { cookie: a.cookie } }).then((r) => r.json());
    assert.equal(exportA.manifestacoes.length, 0);
    assert.ok(!JSON.stringify(exportA).includes('empresa B'));

    // Sem login: tudo de dados responde 401
    for (const path of ['/api/manifestacoes', '/api/problemas', '/api/alertas', '/api/estado', '/api/exportar', '/api/auditoria', '/api/auth/eu']) {
      assert.equal((await fetch(`${base}${path}`)).status, 401, path);
    }
    // Escrita sem o cabeçalho anti-CSRF é recusada mesmo com login
    const semHeader = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: a.cookie },
      body: JSON.stringify({ content: 'Tentativa sem cabeçalho de proteção.' }),
    });
    assert.equal(semHeader.status, 403);
  } finally {
    server.close();
  }
});

test('login: senha errada recusa, bloqueio após tentativas, cookie seguro', async () => {
  process.env.LOGIN_MAX_ATTEMPTS = '3';
  process.env.LOGIN_LOCK_MS = '60000';
  const { server, base } = await startServer();
  try {
    const { setCookie } = await register(base, 'Empresa Login', 'login@empresa.local');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);

    const wrong = () => fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: writeHeaders(),
      body: JSON.stringify({ email: 'login@empresa.local', password: 'senha-errada' }),
    });
    assert.equal((await wrong()).status, 401);
    assert.equal((await wrong()).status, 401);
    assert.equal((await wrong()).status, 429); // terceira: bloqueia
    // Mesmo com a senha certa, bloqueado temporariamente
    const locked = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: writeHeaders(),
      body: JSON.stringify({ email: 'login@empresa.local', password: 'senha-forte-123' }),
    });
    assert.equal(locked.status, 429);
    // E-mail que não existe não revela nada
    const ghost = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: writeHeaders(),
      body: JSON.stringify({ email: 'ninguem@empresa.local', password: 'qualquer-coisa' }),
    });
    assert.equal(ghost.status, 401);
  } finally {
    delete process.env.LOGIN_MAX_ATTEMPTS;
    delete process.env.LOGIN_LOCK_MS;
    server.close();
  }
});

test('conta demo semeada entra sem cadastro e continua isolada', async () => {
  const { server, base } = await startServer();
  try {
    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: writeHeaders(),
      body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const body = await login.json();
    assert.equal(body.user.isDemo, true);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    // Demo não pode ser apagada
    const del = await fetch(`${base}/api/conta`, {
      method: 'DELETE', headers: writeHeaders(cookie),
      body: JSON.stringify({ confirmacao: 'APAGAR', password: DEMO_PASSWORD }),
    });
    assert.equal(del.status, 403);
  } finally {
    server.close();
  }
});

test('LGPD: exportar JSON/CSV, auditoria, retenção e apagar conta', async () => {
  const { server, base } = await startServer();
  try {
    const a = await register(base, 'Empresa LGPD', 'lgpd@empresa.local');
    await addManifestation(base, a.cookie, 'Reclamação recente da empresa LGPD aqui.');
    const antiga = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ content: 'Reclamação bem antiga da empresa LGPD.', date: '2020-01-01', source: 'manual' }),
    });
    assert.equal(antiga.status, 201);

    const json = await fetch(`${base}/api/exportar?formato=json`, { headers: { cookie: a.cookie } }).then((r) => r.json());
    assert.equal(json.manifestacoes.length, 2);
    assert.ok(json.auditoria.some((r) => r.action === 'cadastro'));
    const csv = await fetch(`${base}/api/exportar?formato=csv`, { headers: { cookie: a.cookie } }).then((r) => r.text());
    assert.match(csv, /Reclamação recente/);

    const retencao = await fetch(`${base}/api/privacidade/retencao`, {
      method: 'POST', headers: writeHeaders(a.cookie), body: JSON.stringify({ dias: 365 }),
    }).then((r) => r.json());
    assert.equal(retencao.apagadas, 1);

    const auditoria = await fetch(`${base}/api/auditoria`, { headers: { cookie: a.cookie } }).then((r) => r.json());
    assert.ok(auditoria.registros.some((r) => r.action === 'exportacao'));
    assert.ok(auditoria.registros.some((r) => r.action === 'retencao_aplicada'));

    // Senha errada não apaga; senha certa apaga tudo e o login morre
    const errada = await fetch(`${base}/api/conta`, {
      method: 'DELETE', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ confirmacao: 'APAGAR', password: 'nao-e-essa' }),
    });
    assert.equal(errada.status, 401);
    const ok = await fetch(`${base}/api/conta`, {
      method: 'DELETE', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ confirmacao: 'APAGAR', password: 'senha-forte-123' }),
    });
    assert.equal(ok.status, 200);
    assert.equal((await fetch(`${base}/api/auth/eu`, { headers: { cookie: a.cookie } })).status, 401);
    const relogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: writeHeaders(),
      body: JSON.stringify({ email: 'lgpd@empresa.local', password: 'senha-forte-123' }),
    });
    assert.equal(relogin.status, 401);
  } finally {
    server.close();
  }
});

test('print nunca é guardado: imagem é recusada em todos os caminhos', async () => {
  const { server, base } = await startServer();
  try {
    const a = await register(base, 'Empresa Print', 'print@empresa.local');
    const comImagem = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ content: 'Texto conferido do print aqui.', imagem: 'data:image/png;base64,iVBORw0KGgo=' }),
    });
    assert.equal(comImagem.status, 400);
    const dataUrl = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ content: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg' }),
    });
    assert.equal(dataUrl.status, 400);
    const estado = await fetch(`${base}/api/estado`, {
      method: 'PUT', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ estado: { version: 1, manifestations: [], foto: 'data:image/jpeg;base64,/9j/4AAQ' } }),
    });
    assert.equal(estado.status, 400);
    // Validação de entrada comum
    const curta = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: writeHeaders(a.cookie), body: JSON.stringify({ content: 'oi' }),
    });
    assert.equal(curta.status, 400);
    const fonteRuim = await fetch(`${base}/api/manifestacoes`, {
      method: 'POST', headers: writeHeaders(a.cookie),
      body: JSON.stringify({ content: 'Texto válido de reclamação aqui.', source: 'planeta-marte' }),
    });
    assert.equal(fonteRuim.status, 400);
  } finally {
    server.close();
  }
});

test('cabeçalhos de segurança presentes', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/saude`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  } finally {
    server.close();
  }
});
