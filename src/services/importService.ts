/**
 * Importação de manifestações por planilha (CSV/XLSX).
 *
 * Lê o arquivo no próprio navegador, reconhece colunas comuns em português
 * e inglês, monta uma prévia (o que entra, o que é duplicado, o que é
 * ignorado e por quê) e só entrega as linhas prontas para o AppContext
 * classificar e agrupar. Nenhum dado sai do navegador.
 */
import type { Manifestation, SourceKey } from '../types';
import { todayISO } from '../utils/format';

export interface ImportRow {
  content: string;
  date: string; // ISO yyyy-mm-dd
  source: SourceKey;
  author: string;
  company?: string;
  rating?: number;
  link?: string;
}

export interface ImportPreview {
  fileName: string;
  totalRows: number;
  ready: ImportRow[];
  duplicates: { row: number; content: string; reason: string }[];
  ignored: { row: number; reason: string }[];
  columnsFound: string[];
  warnings: string[];
}

const strip = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Chave de duplicidade: mesmo texto, mesma data e mesmo autor = mesma manifestação. */
export const dedupeKey = (content: string, date: string, author: string) =>
  `${strip(content)}|${date.slice(0, 10)}|${strip(author)}`;

const COLUMN_ALIASES: Record<keyof ImportRow, string[]> = {
  content: ['texto', 'conteudo', 'reclamacao', 'comentario', 'manifestacao', 'avaliacao texto', 'mensagem', 'descricao', 'relato', 'review', 'comment', 'text', 'content', 'feedback', 'opiniao'],
  date: ['data', 'date', 'dia', 'data da reclamacao', 'data do comentario', 'criado em', 'created', 'timestamp'],
  source: ['fonte', 'origem', 'canal', 'plataforma', 'source', 'channel'],
  author: ['autor', 'cliente', 'nome', 'usuario', 'author', 'name', 'customer', 'consumidor'],
  company: ['empresa', 'company', 'marca', 'loja', 'unidade'],
  rating: ['nota', 'avaliacao', 'estrela', 'estrelas', 'rating', 'score', 'stars'],
  link: ['link', 'url', 'endereco'],
};

function findColumn(headers: string[], field: keyof ImportRow): number {
  const aliases = COLUMN_ALIASES[field];
  // Primeiro: igualdade exata do cabeçalho normalizado
  let idx = headers.findIndex((h) => aliases.includes(strip(h)));
  if (idx >= 0) return idx;
  // Depois: cabeçalho contém o apelido (ex.: "Texto da reclamação")
  idx = headers.findIndex((h) => aliases.some((a) => strip(h).includes(a)));
  return idx;
}

export function mapSource(raw: unknown): SourceKey {
  const s = strip(String(raw ?? ''));
  if (!s) return 'manual';
  if (s.includes('reclame')) return 'reclame_aqui';
  if (s.includes('instagram') || s === 'insta') return 'instagram';
  if (s.includes('tiktok') || s.includes('tik tok')) return 'tiktok';
  if (s.includes('google') || s.includes('maps')) return 'google';
  if (s.includes('facebook') || s === 'face') return 'facebook';
  if (s.includes('youtube')) return 'youtube';
  if (s.includes('noticia') || s.includes('jornal') || s.includes('portal')) return 'noticias';
  if (s.includes('concorrente')) return 'site_concorrente';
  if (s.includes('app store') || s.includes('play store') || s.includes('aplicativo') || s === 'app') return 'app_store';
  if (s.includes('forum')) return 'forum';
  if (s.includes('interna') || s.includes('equipe') || s.includes('funcionario')) return 'interna';
  return 'manual';
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Aceita Date do Excel, número de série do Excel, dd/mm/aaaa, aaaa-mm-dd e texto livre. */
export function parseDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return iso(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    // Número de série do Excel (dias desde 1899-12-30)
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(raw).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (m) {
    const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return iso(year, Number(m[2]), Number(m[1]));
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return iso(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  return null;
}

export function parseRating(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.').match(/[\d.]+/)?.[0]);
  if (Number.isNaN(n)) return undefined;
  if (n >= 1 && n <= 5) return Math.round(n);
  if (n > 5 && n <= 10) return Math.max(1, Math.round(n / 2)); // escala 0-10 vira 1-5
  return undefined;
}

/**
 * Lê um arquivo CSV/XLSX e monta a prévia de importação.
 * `existing` são as manifestações já cadastradas, para detectar duplicadas.
 */
export async function previewSpreadsheet(file: File, existing: Manifestation[]): Promise<ImportPreview> {
  // Carrega o leitor de planilha só quando precisa (ele é pesado)
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('A planilha está vazia (nenhuma aba encontrada).');
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1, defval: '', raw: true });

  // Acha a linha de cabeçalho: a primeira (entre as 5 iniciais) com coluna de texto
  let headerRow = -1;
  let columns: Partial<Record<keyof ImportRow, number>> = {};
  for (let i = 0; i < Math.min(matrix.length, 5); i++) {
    const headers = (matrix[i] ?? []).map((c) => String(c ?? ''));
    if (findColumn(headers, 'content') >= 0) {
      headerRow = i;
      (Object.keys(COLUMN_ALIASES) as (keyof ImportRow)[]).forEach((field) => {
        const idx = findColumn(headers, field);
        if (idx >= 0) columns[field] = idx;
      });
      break;
    }
  }
  if (headerRow < 0 || columns.content === undefined) {
    throw new Error('Não encontrei a coluna do texto da reclamação. Use um cabeçalho como "texto", "reclamação" ou "comentário" — ou baixe o modelo pronto.');
  }

  const columnsFound = (Object.keys(columns) as (keyof ImportRow)[]).map(
    (f) => ({ content: 'texto', date: 'data', source: 'fonte', author: 'autor', company: 'empresa', rating: 'nota', link: 'link' })[f],
  );
  const warnings: string[] = [];
  if (columns.date === undefined) warnings.push('Sem coluna de data: vou usar a data de hoje nas linhas importadas.');
  if (columns.source === undefined) warnings.push('Sem coluna de fonte: as linhas entram como "Cadastro manual". Você pode trocar a fonte depois, editando cada uma.');

  const seen = new Map<string, string>();
  existing.forEach((m) => seen.set(dedupeKey(m.content, m.date, m.author), 'já está cadastrada no painel'));

  const ready: ImportRow[] = [];
  const duplicates: ImportPreview['duplicates'] = [];
  const ignored: ImportPreview['ignored'] = [];
  let totalRows = 0;

  for (let i = headerRow + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    const cell = (field: keyof ImportRow) => (columns[field] !== undefined ? cells[columns[field]!] : '');
    const content = String(cell('content') ?? '').trim();
    const isBlankRow = cells.every((c) => String(c ?? '').trim() === '');
    if (isBlankRow) continue;
    totalRows++;
    const rowNumber = i + 1; // número da linha como aparece na planilha
    if (!content) {
      ignored.push({ row: rowNumber, reason: 'linha sem texto de reclamação/comentário' });
      continue;
    }
    if (content.length < 8) {
      ignored.push({ row: rowNumber, reason: `texto muito curto ("${content}") — não dá para analisar` });
      continue;
    }
    const date = parseDate(cell('date')) ?? todayISO();
    const author = String(cell('author') ?? '').trim() || 'Cliente (importado)';
    const key = dedupeKey(content, date, author);
    if (seen.has(key)) {
      duplicates.push({ row: rowNumber, content, reason: seen.get(key)! });
      continue;
    }
    seen.set(key, 'repetida dentro da própria planilha');
    ready.push({
      content,
      date,
      source: mapSource(cell('source')),
      author,
      company: String(cell('company') ?? '').trim() || undefined,
      rating: parseRating(cell('rating')),
      link: String(cell('link') ?? '').trim() || undefined,
    });
  }

  return { fileName: file.name, totalRows, ready, duplicates, ignored, columnsFound, warnings };
}

/** Modelo de planilha para baixar (CSV que abre no Excel/Google Planilhas). */
export function downloadTemplate() {
  const lines = [
    'texto;data;fonte;autor;nota;empresa',
    '"Fiquei horas esperando e ninguém respondeu no chat.";10/12/2026;Google;Maria S.;1;',
    '"O técnico chegou no horário e resolveu tudo, recomendo.";11/12/2026;Instagram;João P.;5;',
    '"Seria ótimo poder remarcar pelo aplicativo sem ligar.";12/12/2026;Manual;Ana R.;;',
  ];
  downloadText('modelo-reclamacoes.csv', '﻿' + lines.join('\r\n'));
}

export function downloadText(fileName: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
