/**
 * Liga o vigia: servidor + verificações periódicas.
 * Configuração por variáveis de ambiente:
 *   PORT                    (padrão 8787)
 *   DB_PATH                 (padrão data/insight.db)
 *   CHECK_INTERVAL_MINUTES  (padrão 60 — de quanto em quanto tempo verificar)
 *   DEMO_SOURCE=1           (liga a fonte simulada de demonstração)
 */
import { openDb } from './db.mjs';
import { listConnectors } from './connectors.mjs';
import { createScheduler } from './scheduler.mjs';
import { createApp } from './app.mjs';

const port = Number(process.env.PORT || 8787);
const intervalMinutes = Number(process.env.CHECK_INTERVAL_MINUTES || 60);

const db = openDb();
const scheduler = createScheduler({
  db,
  connectors: listConnectors(),
  intervalMs: Math.max(1, intervalMinutes) * 60 * 1000,
});
const server = createApp({ db, scheduler });

server.listen(port, () => {
  console.log(`[vigia] servidor no ar em http://localhost:${port}`);
  console.log('[vigia] fontes reais ainda desligadas (aguardando autorização) — veja GET /api/conectores');
  scheduler.start();
  scheduler.runOnce().catch((e) => console.error('[vigia] erro na primeira verificação', e));
});
