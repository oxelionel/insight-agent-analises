/**
 * Caminho único de entrada do vigia:
 * tirar repetidas -> classificar -> guardar -> agrupar parecidas -> alertar
 * problema novo ou grave. Planilha, texto digitado e conectores futuros
 * passam todos por aqui.
 */
import { classify, groupProblems, normalize } from './classifier.mjs';
import { listManifestations } from './db.mjs';

export const dedupeKey = (content, date, author) =>
  `${normalize(content).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()}|${String(date).slice(0, 10)}|${normalize(author).trim()}`;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Recebe linhas cruas [{content, date?, source?, author?, company?, rating?, link?}]
 * e devolve { added, duplicates, ignored, problems, alerts }.
 */
export function ingest(db, rows, originLabel = 'entrada', companyId = null) {
  const before = groupProblems(listManifestations(db, { companyId: companyId ?? undefined }));
  const insert = db.prepare(`
    INSERT OR IGNORE INTO manifestations
      (company_id, source, author, date, content, company, category, sentiment, type, priority, rating, link, dedupe_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let added = 0;
  let duplicates = 0;
  const ignored = [];

  for (const [index, row] of rows.entries()) {
    const content = String(row?.content ?? '').trim();
    if (content.length < 8) {
      ignored.push({ row: index + 1, reason: content ? 'texto muito curto' : 'sem texto' });
      continue;
    }
    const date = /^\d{4}-\d{2}-\d{2}/.test(String(row.date ?? '')) ? String(row.date).slice(0, 10) : today();
    const author = String(row.author ?? '').trim() || 'Cliente';
    const source = String(row.source ?? 'manual');
    const rating = row.rating === undefined || row.rating === null || row.rating === '' ? null : Number(row.rating);
    const c = classify({ content, source, rating });
    const result = insert.run(
      companyId, source, author, date, content, String(row.company ?? ''), c.category, c.sentiment, c.type, c.priority,
      Number.isNaN(rating) ? null : rating, row.link ? String(row.link) : null,
      // A chave de duplicidade leva a empresa na frente: a mesma reclamação
      // pode existir em duas empresas sem uma bloquear a outra.
      `${companyId ?? 'sem-empresa'}|${dedupeKey(content, date, author)}`,
    );
    if (Number(result.changes) > 0) added++;
    else duplicates++;
  }

  const problems = groupProblems(listManifestations(db, { companyId: companyId ?? undefined }));
  const alerts = [];
  if (added > 0) {
    const insertAlert = db.prepare('INSERT INTO alerts (company_id, kind, title, detail) VALUES (?, ?, ?, ?)');
    for (const p of problems) {
      const prev = before.find((b) => b.id === p.id);
      const isNew = !prev;
      const grew = prev && p.count > prev.count;
      const grave = p.severity === 'alta' || p.severity === 'critica';
      if ((isNew && p.count >= 2) || (grew && grave)) {
        const title = isNew ? `Problema novo agrupado: ${p.name}` : `Problema grave crescendo: ${p.name}`;
        const detail = `${p.count} manifestações parecidas (gravidade ${p.severity}) via ${originLabel}. Sugestão: ${p.suggestion}`;
        insertAlert.run(companyId, isNew ? 'problema_novo' : 'problema_grave', title, detail);
        alerts.push({ kind: isNew ? 'problema_novo' : 'problema_grave', title, detail });
      }
    }
  }

  return { added, duplicates, ignored, problems, alerts };
}
