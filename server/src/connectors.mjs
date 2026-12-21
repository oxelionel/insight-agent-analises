/**
 * Conectores de fontes externas — estado honesto de cada um.
 *
 * Nenhum deles coleta dados hoje: cada plataforma exige uma autorização que
 * ainda não existe (aprovação do Google, revisão da Meta, contrato pago do
 * Reclame Aqui; o TikTok nem oferece API oficial de comentários).
 * Quando a autorização existir, cada conector ganha um fetchNew() de verdade
 * devolvendo linhas no mesmo formato da planilha — o resto do vigia
 * (dedupe, classificação, agrupamento, alerta) já está pronto.
 *
 * Interface comum: { id, label, status, missing, enabled, fetchNew() }
 * fetchNew() devolve { items: [...], note: '...' }.
 */

const waiting = (note) => async () => ({ items: [], note });

export function listConnectors(env = process.env) {
  return [
    {
      id: 'google',
      label: 'Google Avaliações',
      status: 'aguardando_aprovacao',
      missing: 'Aprovação do projeto pelo Google (perfil da empresa verificado há 60+ dias, com site) e a empresa piloto autorizar a conta dela.',
      enabled: false,
      fetchNew: waiting('Google ainda não aprovado/autorizado — nada foi coletado.'),
    },
    {
      id: 'instagram',
      label: 'Instagram (e Facebook)',
      status: 'aguardando_autorizacao',
      missing: 'Empresa piloto autorizar a conta profissional dela e, para atender outras empresas, revisão do aplicativo pela Meta + verificação da empresa.',
      enabled: false,
      fetchNew: waiting('Instagram ainda não autorizado — nada foi coletado.'),
    },
    {
      id: 'reclame_aqui',
      label: 'Reclame Aqui',
      status: 'api_paga',
      missing: 'Contratar a API oficial do Reclame Aqui (produto pago, por empresa) e receber as chaves de acesso.',
      enabled: false,
      fetchNew: waiting('API do Reclame Aqui não contratada — nada foi coletado.'),
    },
    {
      id: 'tiktok',
      label: 'TikTok',
      status: 'sem_api_oficial',
      missing: 'O TikTok não oferece API oficial de comentários para empresas. Por enquanto: print/foto ou planilha.',
      enabled: false,
      fetchNew: waiting('TikTok sem API oficial de comentários — nada foi coletado.'),
    },
    {
      id: 'demonstracao',
      label: 'Fonte de demonstração (simulada)',
      status: 'demonstracao',
      missing: 'Nada — é só para testar o vigia. Ligue com DEMO_SOURCE=1. Os dados são fictícios e marcados como demonstração.',
      enabled: env.DEMO_SOURCE === '1',
      fetchNew: async () => ({
        items: [
          { content: '[demonstração] Fiquei horas esperando e ninguém respondeu no chat.', source: 'manual', author: 'Cliente demo', rating: 1 },
          { content: '[demonstração] Demora demais para responder, visualizam e nada.', source: 'manual', author: 'Cliente demo 2', rating: 2 },
        ],
        note: 'Fonte simulada de demonstração — dados fictícios.',
      }),
    },
  ];
}

/** Versão pública (sem a função) para a API responder o estado de cada fonte. */
export function connectorStatus(env = process.env) {
  return listConnectors(env).map(({ fetchNew, ...rest }) => rest);
}
