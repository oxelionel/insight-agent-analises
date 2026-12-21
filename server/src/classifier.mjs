/**
 * Classificação e agrupamento por regras (mesma ideia do app no navegador).
 * Sem IA externa: palavras-chave e padrões conhecidos. É o ponto que, no
 * futuro, pode ser trocado por um modelo de linguagem de verdade.
 */

export const normalize = (t) =>
  ` ${String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ')} `;

const POSITIVE = ['otim', 'excelente', 'rapid', 'educad', 'recomendo', 'parabens', 'resolveu', 'gostei', 'eficiente', 'pontual', 'satisfeit', 'adorei', 'perfeito', 'nota 10'];
const NEGATIVE = ['demor', 'pessim', 'absurd', 'ninguem', 'nunca', 'nao apareceu', 'atras', 'erro', 'trava', 'caro', 'decepcion', 'horrivel', 'ruim', 'cobraram', 'sem resposta', 'desisti', 'perdi', 'nao consigo', 'surpresa', 'pior', 'reclam', 'nao funciona', 'esperando', 'sem aviso', 'terceira vez'];
const SUGGESTION = ['poderiam', 'seria bom', 'seria otimo', 'sugiro', 'sugestao', 'gostaria', 'deveriam', 'que tal', 'podiam', 'poderia'];
const URGENT = ['terceira vez', 'segunda vez', 'de novo', 'novamente', 'nunca', 'absurd', 'desisti', 'perdi', 'urgente', 'emergencia', 'sem resposta', 'ninguem responde', 'horas esperando'];

const CATEGORY_KEYWORDS = [
  ['pos_venda', ['garantia', 'pos-venda', 'pos venda', 'depois do servico', 'voltou']],
  ['prazo', ['atras', 'prazo', 'pontual', 'horario marcado', 'remarc']],
  ['preco', ['preco', 'valor', 'cobr', 'caro', 'orcamento', 'parcel', 'taxa', 'pagamento']],
  ['tecnologia', ['app', 'aplicativo', 'site', 'login', 'sistema', 'trava', 'bug']],
  ['comunicacao', ['status', 'acompanhar', 'aviso', 'avisou', 'informacao', 'atualizacao', 'previsao']],
  ['atendimento', ['atendimento', 'atender', 'atende', 'chat', 'whatsapp', 'responder', 'central', 'telefone', 'falar com', 'mensagens']],
  ['seguranca', ['seguranc', 'dados', 'golpe', 'fraude']],
  ['acessibilidade', ['acessib', 'idoso', 'deficien', 'libras']],
  ['inovacao', ['assinatura', 'inovac', 'tendencia', 'novo servico']],
  ['entrega', ['entrega', 'peca', 'material']],
  ['experiencia', ['experiencia', 'facil', 'dificil', 'confuso']],
  ['qualidade', ['servico', 'acabamento', 'qualidade', 'tecnico']],
];

/** Problemas conhecidos: reclamações com esses padrões caem no mesmo grupo. */
export const PROBLEM_PATTERNS = [
  { id: 'p-demora-atendimento', name: 'Demora no atendimento', category: 'atendimento', patterns: ['demor', 'esper', 'ninguem retorna', 'ninguem responde', 'sem resposta', 'nao respond', 'visualiz', 'fila', 'horas no chat', 'nao atende', 'ninguem atende'], suggestion: 'Reforçar o atendimento nos horários de pico e responder em até X minutos no chat/WhatsApp.' },
  { id: 'p-fora-horario', name: 'Atendimento indisponível fora do horário comercial', category: 'atendimento', patterns: ['fim de semana', 'final de semana', 'sabado', 'domingo', 'a noite', 'de noite', 'depois das 18', 'fora do horario', 'madrugada', 'feriado', 'emergencia', 'horario comercial'], suggestion: 'Criar canal de urgência fora do horário (plantão ou assistente virtual com retorno garantido).' },
  { id: 'p-atraso-tecnico', name: 'Atrasos e não comparecimento de técnicos', category: 'prazo', patterns: ['atras', 'nao apareceu', 'nao compareceu', 'chegou tarde', 'remarc', 'janela de horario', 'faltou', 'perdi o dia', 'furou'], suggestion: 'Confirmar a visita na véspera, avisar atrasos com antecedência e oferecer remarcação sem custo.' },
  { id: 'p-falta-rastreio', name: 'Falta de visibilidade do status do serviço', category: 'comunicacao', patterns: ['onde esta', 'status', 'acompanhar', 'rastre', 'nao sei quando', 'previsao', 'tempo real', 'sem informacao', 'a caminho', 'nenhuma atualizacao'], suggestion: 'Enviar atualizações automáticas de status (a caminho, chegou, concluiu) por WhatsApp/e-mail.' },
  { id: 'p-preco-transparencia', name: 'Orçamentos pouco transparentes', category: 'preco', patterns: ['orcamento', 'cobra', 'cobraram', 'valor diferente', 'taxa', 'mais caro', 'surpresa', 'valor final', 'preco', 'cobrado'], suggestion: 'Orçamento fechado e aprovado pelo cliente antes do serviço, sem taxa surpresa.' },
  { id: 'p-app-instabilidade', name: 'Instabilidade do aplicativo e do agendamento online', category: 'tecnologia', patterns: ['trava', 'erro ao', 'erro no', 'login', 'nao carrega', 'bug', 'fecha sozinho', 'site caiu', 'app nao', 'aplicativo nao'], suggestion: 'Corrigir os erros mais relatados do app/site e testar o agendamento de ponta a ponta.' },
  { id: 'p-pos-venda', name: 'Pós-venda e garantia deficientes', category: 'pos_venda', patterns: ['garantia', 'voltou a', 'problema voltou', 'de novo', 'novamente', 'retorno do tecnico', 'pos-venda', 'pos venda', 'depois do servico'], suggestion: 'Retorno de garantia com prazo curto e acompanhamento depois do serviço.' },
  { id: 'p-pagamento', name: 'Poucas opções de pagamento', category: 'preco', patterns: ['parcel', 'boleto', 'em vezes', 'mais vezes', 'dividir', 'formas de pagamento', 'opcoes de pagamento'], suggestion: 'Ampliar parcelamento e formas de pagamento aceitas.' },
];

export function classifySentiment(text) {
  const n = normalize(text);
  if (SUGGESTION.some((w) => n.includes(w))) {
    return NEGATIVE.filter((w) => n.includes(w)).length >= 2 ? 'negativo' : 'neutro';
  }
  const pos = POSITIVE.filter((w) => n.includes(w)).length;
  const neg = NEGATIVE.filter((w) => n.includes(w)).length + (n.includes(' nao ') ? 0.5 : 0);
  if (pos === 0 && neg === 0) return 'neutro';
  if (pos > neg) return 'positivo';
  if (neg > pos) return 'negativo';
  return 'neutro';
}

export function classifyCategory(text) {
  const n = normalize(text);
  let best = 'qualidade';
  let bestScore = 0;
  CATEGORY_KEYWORDS.forEach(([cat, words], idx) => {
    const score = words.filter((w) => n.includes(w)).length + (CATEGORY_KEYWORDS.length - idx) * 0.01;
    if (words.some((w) => n.includes(w)) && score > bestScore) {
      best = cat;
      bestScore = score;
    }
  });
  return best;
}

export function classifyType(text, source, sentiment) {
  const n = normalize(text);
  if (source === 'noticias') return 'noticia';
  if (source === 'site_concorrente') return 'concorrente';
  if (source === 'interna' || SUGGESTION.some((w) => n.includes(w))) return 'sugestao';
  if (sentiment === 'negativo') return 'reclamacao';
  if (sentiment === 'positivo') return 'elogio';
  return 'neutro';
}

export function classifyPriority(text, sentiment, rating) {
  if (rating !== undefined && rating !== null && !Number.isNaN(Number(rating))) {
    const r = Number(rating);
    if (r <= 2) return 'alta';
    if (r === 3) return 'media';
    return 'baixa';
  }
  if (sentiment === 'positivo') return 'baixa';
  const n = normalize(text);
  if (URGENT.some((w) => n.includes(w))) return 'alta';
  return sentiment === 'negativo' ? 'media' : 'baixa';
}

/** Classifica uma manifestação crua {content, source, rating?}. */
export function classify(row) {
  let sentiment = classifySentiment(row.content);
  const rating = row.rating === undefined || row.rating === null ? undefined : Number(row.rating);
  if (rating !== undefined && !Number.isNaN(rating)) {
    if (rating <= 2) sentiment = 'negativo';
    else if (rating >= 4) sentiment = 'positivo';
  }
  return {
    sentiment,
    category: classifyCategory(row.content),
    type: classifyType(row.content, row.source ?? 'manual', sentiment),
    priority: classifyPriority(row.content, sentiment, rating),
  };
}

export function matchProblemIds(m) {
  if (!['reclamacao', 'sugestao', 'neutro'].includes(m.type)) return [];
  if (m.sentiment === 'positivo') return [];
  const n = normalize(m.content);
  return PROBLEM_PATTERNS
    .map((d) => ({ id: d.id, hits: d.patterns.filter((p) => n.includes(p)).length }))
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map((r) => r.id);
}

/** Agrupa manifestações parecidas nos problemas conhecidos, com gravidade e sugestão. */
export function groupProblems(manifestations) {
  const problems = [];
  for (const def of PROBLEM_PATTERNS) {
    const evidence = manifestations.filter((m) => matchProblemIds(m).includes(def.id));
    if (evidence.length === 0) continue;
    const neg = evidence.filter((e) => e.sentiment === 'negativo').length;
    const high = evidence.filter((e) => e.priority === 'alta').length;
    const score = Math.min(evidence.length, 6) / 6 * 4 + neg * 0.5 + high * 0.8;
    const severity = score >= 7 ? 'critica' : score >= 5 ? 'alta' : score >= 3 ? 'media' : 'baixa';
    problems.push({
      id: def.id,
      name: def.name,
      category: def.category,
      count: evidence.length,
      negatives: neg,
      highPriority: high,
      severity,
      severityScore: Math.round(score * 10) / 10,
      suggestion: def.suggestion,
      sources: [...new Set(evidence.map((e) => e.source))],
      evidenceIds: evidence.map((e) => e.id),
    });
  }
  return problems.sort((a, b) => b.severityScore - a.severityScore);
}
