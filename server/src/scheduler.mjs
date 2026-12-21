/**
 * O vigia: de tempos em tempos, pergunta a cada fonte ligada
 * "chegou reclamação nova?" e manda o que chegar pelo caminho único
 * (dedupe -> classificação -> agrupamento -> alerta).
 *
 * Hoje nenhuma fonte real está ligada (ver connectors.mjs), então as
 * verificações registram honestamente que nada foi coletado — a estrutura
 * fica pronta para quando as autorizações existirem.
 */
import { ingest } from './pipeline.mjs';

export function createScheduler({ db, connectors, intervalMs = 60 * 60 * 1000, logger = console, companyId = null }) {
  let timer = null;
  let running = false;

  async function runOnce(runCompanyId = companyId) {
    if (running) return { skipped: true, results: [] };
    running = true;
    const results = [];
    try {
      for (const connector of connectors) {
        const run = db.prepare('INSERT INTO runs (company_id, connector, status) VALUES (?, ?, ?)').run(runCompanyId, connector.id, 'rodando');
        const runId = Number(run.lastInsertRowid);
        try {
          if (!connector.enabled) {
            const note = `Fonte desligada (${connector.status}). Falta: ${connector.missing}`;
            db.prepare("UPDATE runs SET finished_at = datetime('now'), status = 'desligado', detail = ? WHERE id = ?").run(note, runId);
            results.push({ connector: connector.id, status: 'desligado', found: 0, added: 0, note });
            continue;
          }
          const { items, note } = await connector.fetchNew();
          const outcome = ingest(db, items ?? [], connector.label, runCompanyId);
          db.prepare("UPDATE runs SET finished_at = datetime('now'), status = 'ok', found = ?, added = ?, detail = ? WHERE id = ?")
            .run((items ?? []).length, outcome.added, note ?? '', runId);
          results.push({ connector: connector.id, status: 'ok', found: (items ?? []).length, added: outcome.added, duplicates: outcome.duplicates, alerts: outcome.alerts, note });
        } catch (err) {
          db.prepare("UPDATE runs SET finished_at = datetime('now'), status = 'erro', detail = ? WHERE id = ?")
            .run(String(err?.message ?? err), runId);
          results.push({ connector: connector.id, status: 'erro', found: 0, added: 0, note: String(err?.message ?? err) });
        }
      }
    } finally {
      running = false;
    }
    logger.log(`[vigia] verificação concluída: ${results.map((r) => `${r.connector}=${r.status}(+${r.added})`).join(' ')}`);
    return { skipped: false, results };
  }

  return {
    runOnce,
    start() {
      if (timer) return;
      logger.log(`[vigia] ligado: verificando a cada ${Math.round(intervalMs / 1000)}s.`);
      timer = setInterval(() => { runOnce().catch((e) => logger.error('[vigia] erro', e)); }, intervalMs);
      timer.unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    get running() { return running; },
  };
}
