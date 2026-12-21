/**
 * Liga o Insight Agent: tela (se o build existir) + API com login +
 * vigia com verificações periódicas.
 * Configuração por variáveis de ambiente (ver .env.example na raiz):
 *   PORT                    (padrão 8787)
 *   DB_PATH                 (padrão data/insight.db)
 *   CHECK_INTERVAL_MINUTES  (padrão 60 — de quanto em quanto tempo verificar)
 *   DEMO_SOURCE=1           (liga a fonte simulada, só na conta demo)
 *   RETENTION_DAYS          (ex.: 365 — apaga manifestações mais antigas)
 *   COOKIE_SECURE=1         (atrás de HTTPS; o proxy também é detectado)
 *   ALLOWED_ORIGINS         (origens extras permitidas, separadas por vírgula)
 */
import { applyRetention, openDb } from './db.mjs';
import { listConnectors } from './connectors.mjs';
import { createScheduler } from './scheduler.mjs';
import { createApp } from './app.mjs';
import { DEMO_EMAIL, ensureDemoAccount } from './auth.mjs';

const port = Number(process.env.PORT || 8787);
const intervalMinutes = Number(process.env.CHECK_INTERVAL_MINUTES || 60);
const retentionDays = Number(process.env.RETENTION_DAYS || 0);

const db = openDb();
const demo = ensureDemoAccount(db);
const scheduler = createScheduler({
  db,
  connectors: listConnectors(),
  intervalMs: Math.max(1, intervalMinutes) * 60 * 1000,
  // A ronda automática só alimenta a conta de demonstração enquanto
  // nenhuma fonte real está autorizada — nunca mistura empresas.
  companyId: demo.company_id,
});
const server = createApp({ db, scheduler });

function runRetention() {
  if (!retentionDays) return;
  const removed = applyRetention(db, retentionDays);
  if (removed > 0) console.log(`[lgpd] retenção de ${retentionDays} dia(s): ${removed} manifestação(ões) antiga(s) apagada(s).`);
}

server.listen(port, () => {
  console.log(`[insight] servidor no ar em http://localhost:${port}`);
  console.log(`[insight] conta de demonstração: ${DEMO_EMAIL} (senha no README — dados fictícios)`);
  console.log('[vigia] fontes reais ainda desligadas (aguardando autorização) — veja GET /api/conectores');
  runRetention();
  const retentionTimer = setInterval(runRetention, 24 * 60 * 60 * 1000);
  retentionTimer.unref?.();
  scheduler.start();
  scheduler.runOnce().catch((e) => console.error('[vigia] erro na primeira verificação', e));
});
