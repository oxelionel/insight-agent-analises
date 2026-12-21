/**
 * Leitura de planilha no servidor (CSV e XLSX), reconhecendo as mesmas
 * colunas em português/inglês que o app no navegador reconhece.
 */
import { normalize } from './classifier.mjs';

const ALIASES = {
  content: ['texto', 'conteudo', 'reclamacao', 'comentario', 'manifestacao', 'mensagem', 'descricao', 'relato', 'review', 'comment', 'text', 'content', 'feedback', 'opiniao'],
  date: ['data', 'date', 'dia', 'criado em', 'created'],
  source: ['fonte', 'origem', 'canal', 'plataforma', 'source', 'channel'],
  author: ['autor', 'cliente', 'nome', 'usuario', 'author', 'name', 'customer', 'consumidor'],
  company: ['empresa', 'company', 'marca', 'loja', 'unidade'],
  rating: ['nota', 'avaliacao', 'estrela', 'estrelas', 'rating', 'score', 'stars'],
  link: ['link', 'url'],
};

const strip = (t) => normalize(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function mapSource(raw) {
  const s = strip(raw ?? '');
  if (!s) return 'manual';
  if (s.includes('reclame')) return 'reclame_aqui';
  if (s.includes('instagram')) return 'instagram';
  if (s.includes('tiktok') || s.includes('tik tok')) return 'tiktok';
  if (s.includes('google') || s.includes('maps')) return 'google';
  if (s.includes('facebook')) return 'facebook';
  if (s.includes('youtube')) return 'youtube';
  if (s.includes('noticia')) return 'noticias';
  if (s.includes('concorrente')) return 'site_concorrente';
  if (s.includes('app store') || s.includes('play store')) return 'app_store';
  if (s.includes('forum')) return 'forum';
  if (s.includes('interna')) return 'interna';
  return 'manual';
}

const pad = (n) => String(n).padStart(2, '0');

export function parseDate(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())}`;
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(raw).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (m) {
    const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${year}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  }
  return null;
}

export function parseRating(raw) {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.').match(/[\d.]+/)?.[0]);
  if (Number.isNaN(n)) return undefined;
  if (n >= 1 && n <= 5) return Math.round(n);
  if (n > 5 && n <= 10) return Math.max(1, Math.round(n / 2));
  return undefined;
}

/** Matriz (linhas x colunas) -> linhas prontas para o pipeline. */
export function rowsFromMatrix(matrix) {
  let headerRow = -1;
  let columns = {};
  for (let i = 0; i < Math.min(matrix.length, 5); i++) {
    const headers = (matrix[i] ?? []).map((c) => strip(c ?? ''));
    const find = (field) => {
      let idx = headers.findIndex((h) => ALIASES[field].includes(h));
      if (idx < 0) idx = headers.findIndex((h) => ALIASES[field].some((a) => h.includes(a)));
      return idx;
    };
    if (find('content') >= 0) {
      headerRow = i;
      for (const field of Object.keys(ALIASES)) {
        const idx = find(field);
        if (idx >= 0) columns[field] = idx;
      }
      break;
    }
  }
  if (headerRow < 0) {
    throw new Error('Não encontrei a coluna do texto. Use um cabeçalho como "texto", "reclamação" ou "comentário".');
  }
  const rows = [];
  for (let i = headerRow + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    if (cells.every((c) => String(c ?? '').trim() === '')) continue;
    const cell = (field) => (columns[field] !== undefined ? cells[columns[field]] : '');
    rows.push({
      content: String(cell('content') ?? '').trim(),
      date: parseDate(cell('date')) ?? undefined,
      source: mapSource(cell('source')),
      author: String(cell('author') ?? '').trim() || undefined,
      company: String(cell('company') ?? '').trim() || undefined,
      rating: parseRating(cell('rating')),
      link: String(cell('link') ?? '').trim() || undefined,
    });
  }
  return rows;
}

/** CSV simples com aspas, separador ; ou , detectado pelo cabeçalho. */
export function parseCsv(text) {
  const clean = String(text).replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/)[0] ?? '';
  const delimiter = (firstLine.match(/;/g) ?? []).length >= (firstLine.match(/,/g) ?? []).length ? ';' : ',';
  const matrix = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delimiter) { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/, '')); matrix.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length > 0) { row.push(field.replace(/\r$/, '')); matrix.push(row); }
  return rowsFromMatrix(matrix);
}

/** XLSX (Buffer) -> linhas prontas. Usa a biblioteca xlsx declarada no package.json do servidor. */
export async function parseXlsx(buffer) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error('Planilha vazia.');
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
  return rowsFromMatrix(matrix);
}
