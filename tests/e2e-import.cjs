// Teste das entradas novas: importar planilha de exemplo + ler print (OCR).
// Uso: sirva o build (npm run preview) e execute
//   BASE=http://localhost:4173/ node tests/e2e-import.cjs
// Requer o pacote 'playwright' (já declarado) e internet na primeira leitura
// de print (o leitor de texto baixa o pacote em português).
const { chromium } = (() => { try { return require('playwright'); } catch { return require(process.env.PLAYWRIGHT_PATH); } })();
const path = require('path');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || path.join(__dirname, '../docs/screenshots-importacao');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}#/monitoramento`);
  await page.waitForSelector('button:has-text("Importar planilha")', { timeout: 15000 });

  // 1. Os três caminhos estão visíveis
  ok('botão digitar visível', await page.locator('button:has-text("Adicionar digitando")').count() > 0);
  ok('botão planilha visível', await page.locator('button:has-text("Importar planilha")').count() > 0);
  ok('botão print/foto visível', await page.locator('button:has-text("Adicionar por print/foto")').count() > 0);
  await page.screenshot({ path: `${SHOTS}/01-tres-caminhos.png` });

  const before = await page.locator('main ul > li').count();

  // 2. Importar a planilha de exemplo (16 prontas, 1 duplicada, 1 ignorada)
  await page.click('button:has-text("Importar planilha")');
  await page.waitForSelector('text=Importar reclamações de uma planilha');
  await page.setInputFiles('input[aria-label="Arquivo da planilha"]', path.join(__dirname, '../docs/exemplo-reclamacoes.csv'));
  await page.waitForSelector('text=Prontas para importar', { timeout: 30000 });
  const previewText = await page.locator('div[role=dialog]').innerText();
  ok('prévia mostra 16 prontas', /16\s*\nProntas para importar/.test(previewText), previewText.split('\n').slice(0, 8).join(' | '));
  ok('prévia mostra duplicada pulada', previewText.includes('Duplicadas'));
  ok('prévia mostra ignorada com motivo', previewText.includes('linha sem texto'));
  await page.screenshot({ path: `${SHOTS}/02-previa-planilha.png` });

  await page.click('button:has-text("Importar 16 e agrupar")');
  await page.waitForSelector('text=importadas, classificadas e agrupadas', { timeout: 30000 });
  const doneText = await page.locator('div[role=dialog]').innerText();
  ok('resultado mostra problemas agrupados', doneText.includes('Demora no atendimento'));
  await page.screenshot({ path: `${SHOTS}/03-resultado-planilha.png` });
  await page.click('div[role=dialog] button:has-text("Fechar")');
  await page.waitForTimeout(400);
  const afterSheet = await page.locator('main ul > li').count();
  ok('lista cresceu com a importação', afterSheet === before + 16, `(${before} -> ${afterSheet})`);

  // 3. Print/foto: OCR lê, pessoa confere, salva e agrupa
  // A imagem de exemplo é gerada na hora (não guardamos imagem binária no repo).
  const fixture = path.join(__dirname, 'fixtures/print-reclamacao.png');
  if (!fs.existsSync(fixture)) {
    fs.mkdirSync(path.dirname(fixture), { recursive: true });
    const shot = await ctx.newPage();
    await shot.setViewportSize({ width: 900, height: 320 });
    await shot.setContent(
      '<body style="font-family:Arial,sans-serif;padding:40px;background:#fff;color:#111">' +
        '<h2>Maria S. - avaliacao 1 estrela</h2>' +
        '<p style="font-size:28px">Fiquei horas esperando e ninguem respondeu no chat. Um absurdo, nunca mais compro aqui.</p></body>',
    );
    await shot.screenshot({ path: fixture });
    await shot.close();
  }
  await page.click('button:has-text("Adicionar por print/foto")');
  await page.waitForSelector('text=Adicionar por print ou foto');
  await page.setInputFiles('input[aria-label="Imagens dos prints"]', fixture);
  // OCR pode demorar na primeira vez (baixa o pacote em português)
  await page.waitForFunction(
    () => {
      const ta = document.querySelector('div[role=dialog] textarea');
      return ta && ta.value.trim().length >= 8;
    },
    null,
    { timeout: 180000 },
  );
  const ocrText = await page.locator('div[role=dialog] textarea').inputValue();
  ok('OCR leu o texto do print', /esperando|respondeu|chat/i.test(ocrText), `("${ocrText.slice(0, 90)}")`);
  ok('aviso de conferir antes de salvar', (await page.locator('div[role=dialog]').innerText()).includes('Confira o texto lido'));
  await page.screenshot({ path: `${SHOTS}/04-print-conferir.png` });

  await page.click('button:has-text("Salvar 1 e agrupar")');
  await page.waitForSelector('text=do print entraram', { timeout: 30000 });
  const ocrDone = await page.locator('div[role=dialog]').innerText();
  ok('print salvo e agrupado', ocrDone.includes('Demora no atendimento'));
  await page.screenshot({ path: `${SHOTS}/05-resultado-print.png` });
  await page.click('div[role=dialog] button:has-text("Fechar")');
  await page.waitForTimeout(400);
  const afterOcr = await page.locator('main ul > li').count();
  ok('lista cresceu com o print', afterOcr === afterSheet + 1, `(${afterSheet} -> ${afterOcr})`);

  ok('sem erros de JavaScript no console', errors.length === 0, errors.slice(0, 2).join(' | '));

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n${passed}/${results.length} verificações passaram`);
  await browser.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => {
  console.error('ERRO NO TESTE:', e);
  process.exit(1);
});
