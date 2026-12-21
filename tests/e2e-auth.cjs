// Teste ponta a ponta COM servidor: login, conta demo, cadastro, sair e
// demonstração pública. Uso:
//   1. npm run build
//   2. DB_PATH=/tmp/insight-teste.db PORT=8787 npm run server   (outro terminal)
//   3. BASE=http://localhost:8787/ node tests/e2e-auth.cjs
const { chromium } = (() => { try { return require('playwright'); } catch { return require(process.env.PLAYWRIGHT_PATH); } })();
const BASE = process.env.BASE || 'http://localhost:8787/';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 1. Com servidor no ar, abre na tela de login
  await page.goto(BASE);
  await page.waitForSelector('text=Testar com a conta de demonstração', { timeout: 10000 });
  ok('servidor no ar: tela de login aparece', true);

  // 2. Senha errada mostra erro e não entra
  await page.fill('input[type="email"]', 'demo@insightagent.local');
  await page.fill('input[type="password"]', 'senha-errada');
  await page.click('form button[type="submit"]');
  await page.waitForSelector('[role="alert"]');
  ok('login com senha errada é recusado na tela', /incorretos|tentativas/i.test(await page.locator('[role="alert"]').textContent()));

  // 3. Conta demo entra e o modo fica claro
  await page.click('button:has-text("Testar com a conta de demonstração")');
  await page.waitForSelector('text=Conta da empresa:', { timeout: 10000 });
  const banner = await page.locator('[role="status"]').first().textContent();
  ok('conta demo entra com banner de modo servidor', /demonstração, dados fictícios/.test(banner), banner.trim().slice(0, 80));
  await page.waitForSelector('text=O que o mercado está dizendo?');
  ok('dashboard da conta demo carrega com dados fictícios', true);

  // 4. Sair volta para o login
  await page.click('button:has-text("Sair")');
  await page.waitForSelector('text=Testar com a conta de demonstração');
  ok('sair volta para a tela de login', true);

  // 5. Cadastro de empresa nova entra vazia, com o nome cadastrado
  const email = `empresa-${Date.now()}@teste.local`;
  await page.click('button[role="tab"]:has-text("Cadastrar empresa")');
  await page.fill('input[autocomplete="organization"]', 'Empresa do Teste E2E');
  await page.fill('input[autocomplete="name"]', 'Pessoa do Teste');
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', 'senha-de-teste-123');
  await page.click('button:has-text("Criar conta da empresa")');
  await page.waitForSelector('text=Empresa do Teste E2E', { timeout: 10000 });
  ok('cadastro cria empresa e entra', true);

  // 6. Recarregar mantém o login (sessão no servidor)
  await page.reload();
  await page.waitForSelector('text=Conta da empresa:', { timeout: 10000 });
  ok('recarregar mantém a sessão', true);

  // 7. Demonstração pública sem login continua funcionando
  await page.click('button:has-text("Sair")');
  await page.waitForSelector('text=Continuar na demonstração pública');
  await page.click('button:has-text("Continuar na demonstração pública")');
  await page.waitForSelector('text=Demonstração pública:');
  await page.waitForSelector('text=O que o mercado está dizendo?');
  ok('demonstração pública abre sem login, com banner claro', true);

  ok('sem erros de página', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close();
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n${passed}/${results.length} testes passaram`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
