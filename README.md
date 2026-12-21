# Insight Agent

> **Do feedback à estratégia. Da crítica à oportunidade.**

Plataforma de inteligência estratégica que transforma reclamações, sugestões, avaliações, notícias e informações sobre concorrentes em **oportunidades de melhoria, soluções e planos de implementação** — com autorização humana antes de qualquer execução.

**Versão 1.2 — demonstração pública + produto com login.** Sem servidor, a demonstração pública roda com dados fictícios no navegador. Com o servidor ligado (`server/`), há **cadastro e login por empresa, dados separados por empresa** e as entradas reais funcionando: importar planilha, mandar print/foto (lido no navegador, imagem nunca guardada) e digitar reclamações — o sistema classifica e agrupa. A conexão automática com Google, Instagram, Reclame Aqui e TikTok ainda depende de autorização de cada plataforma (ver Limitações).

## Para quem está avaliando este projeto

- **O que é:** uma plataforma demonstrativa que transforma reclamações e feedbacks de clientes em oportunidades de melhoria, soluções e planos de ação — sempre com aprovação humana antes de executar qualquer coisa.
- **Problema que resolve:** empresas recebem críticas e sugestões espalhadas por vários canais e quase nunca transformam isso em decisão. Aqui, esse caminho inteiro fica visível numa tela só.
- **Como testar em 1 minuto:** abra a demonstração, vá em *Monitoramento* e importe o arquivo `docs/exemplo-reclamacoes.csv` (ou mande um print de uma reclamação, ou digite uma). O sistema classifica, tira as repetidas e agrupa as parecidas em problemas com sugestão de melhoria — depois é só seguir para oportunidade, solução e plano.
- **Conta de teste (com servidor):** `demo@insightagent.local` · senha `Demo@2026` — empresa de demonstração com dados fictícios, separada das empresas reais. Ou cadastre a sua empresa na própria tela de login.
- **Demonstração no ar:** [COLAR LINK AQUI]
- **Vídeo de apresentação:** [COLAR LINK AQUI]
- **Transparência:** os dados de exemplo são fictícios e a análise usa regras e palavras-chave locais (sem IA externa). A coleta automática nas plataformas ainda não está ligada porque cada uma exige autorização própria (Google aprova o projeto, Meta revisa o aplicativo, Reclame Aqui cobra pela API, TikTok não tem API oficial de comentários) — o servidor "vigia" que fará as rondas já existe em `server/`, com o estado honesto de cada fonte. O que este projeto prova é a construção do produto: interface, importação real, leitura de print, regras de negócio, testes automatizados e exportação de relatórios/apresentações.

![Visão geral](docs/screenshots/01-dashboard.png)

---

## Sumário

- [Problema](#problema)
- [Solução e proposta de valor](#solução-e-proposta-de-valor)
- [Funcionalidades](#funcionalidades)
- [Como executar localmente](#como-executar-localmente)
- [Roteiro de demonstração](#roteiro-de-demonstração-10-minutos)
- [Arquitetura](#arquitetura)
- [Tecnologias](#tecnologias)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Dados demonstrativos](#dados-demonstrativos)
- [Limitações do MVP](#limitações-do-mvp)
- [Roadmap e integrações futuras](#roadmap-e-integrações-futuras)

---

## Problema

Empresas recebem diariamente reclamações, comentários em redes sociais, sugestões, avaliações, notícias do setor e sinais de concorrentes. Essas informações ficam espalhadas por várias plataformas e quase nunca viram decisões estratégicas: problemas recorrentes passam despercebidos, oportunidades de inovação se perdem e a empresa reage tarde aos movimentos do mercado.

## Solução e proposta de valor

O Insight Agent funciona como um **analista estratégico virtual**. Ele não apenas resume comentários: ele compreende o contexto, agrupa manifestações escritas de formas diferentes que apontam para o mesmo problema, avalia a gravidade, compara a empresa com concorrentes, propõe soluções, estrutura planos de implementação e apresenta tudo de forma executiva.

O diferencial é o **ciclo completo**, representado visualmente no painel:

```
ESCUTAR → ANALISAR → IDENTIFICAR → COMPARAR → PROPOR → PLANEJAR → AUTORIZAR → EXECUTAR
```

- Uma **reclamação recorrente** pode revelar uma falha estrutural.
- Uma **sugestão** de cliente pode ser uma oportunidade de inovação.
- Um **recurso de concorrente** pode ser uma vantagem competitiva a desenvolver.
- Uma **notícia** pode indicar uma mudança de mercado.

O sistema atende empresas de qualquer segmento (educação, saúde, comércio, tecnologia, serviços, transporte, alimentação etc.): o contexto da empresa é cadastrável.

## Funcionalidades

| Módulo | O que faz |
|---|---|
| **Visão geral** | Indicadores calculados a partir dos dados (manifestações, reclamações, sugestões, problemas recorrentes, oportunidades, soluções, autorizações pendentes, melhorias implementadas), 5 gráficos, “O que o mercado está dizendo?”, “Oportunidades que merecem atenção” e “Recomendação do Insight Agent”. |
| **Minha empresa** | Cadastro e edição de nome, segmento, descrição, produtos, serviços, público-alvo, diferenciais, dificuldades, recursos oferecidos e objetivos estratégicos. |
| **Monitoramento** | Central de manifestações com 11 categorias de fontes demonstrativas, cadastro manual com classificação automática, edição, exclusão com confirmação, busca e filtros (fonte, data, categoria, sentimento, prioridade, status). Botão **Analisar manifestações** com feedback por etapas. |
| **Análise inteligente** | Sentimento, classificação temática (12 categorias), agrupamento de recorrência, gravidade (baixa/média/alta/crítica) com pontuação explicada, e separação explícita entre **dados observados**, **interpretações do agente** e **hipóteses a validar**. Inclui um laboratório de classificação em tempo real. |
| **Concorrentes** | Cadastro de concorrentes, tabela comparativa por critério, gráfico, matriz de recursos e a seção **“O que os concorrentes oferecem e minha empresa ainda não oferece?”**, que transforma lacunas em oportunidades. |
| **Oportunidades** | Radar com 8 tipos de oportunidade, ranking de prioridade, **matriz impacto x esforço** interativa, status e detalhes com evidências. |
| **Soluções** | Agente de soluções: problema, contexto, análise, solução proposta, benefícios, recursos (pessoas, ferramentas, tecnologia, orçamento), complexidade, prazo, indicadores, riscos e recomendação final (implementar, testar, investigar ou descartar) — contextualizados com as evidências do sistema. |
| **Planos de ação** | Etapas com checklist, responsáveis e prazos editáveis, progresso, cronograma (Gantt), indicadores com valor atual, riscos e recursos. **Fluxo de autorização** com tela de revisão e confirmação explícita, e **execução demonstrativa** simulada. |
| **Relatórios** | Relatório executivo com capa e 14 seções construído com os dados do período selecionado; exportação em **PDF** pela impressão do navegador. |
| **Apresentações** | **Insight Presentation Builder**: 12 slides no padrão de consultoria, navegação por teclado, miniaturas, modo apresentação em tela cheia, edição de textos e exportação em **PPTX** e **PDF**. |
| **Histórico** | Auditoria de todas as ações em linha do tempo, com filtros por tipo, status, responsável e texto. |
| **Configurações** | Perfil, animações, backup/importação em JSON, restauração dos dados demonstrativos e visão da camada de provedores e integrações futuras. |

Recursos gerais: busca global, notificações, modais, mensagens de sucesso e erro, estados vazios e layout responsivo (desktop e tablet). **Dois modos, sempre indicados no topo da tela:** demonstração pública (dados fictícios no `localStorage` deste navegador) e conta da empresa (login, dados no servidor separados por empresa).

### Autorização humana

O agente recomenda e planeja, mas **não executa nada sem autorização**:

`Em elaboração → Aguardando autorização → Aprovado → Em execução demonstrativa → Concluído` (além de `Reprovado` e `Cancelado`).

O botão **Aprovar** só é liberado após marcar *“Confirmo que revisei a proposta e autorizo sua execução demonstrativa.”* A execução é **simulada** e isso fica explícito na interface.

## Como as reclamações entram

Na tela **Monitoramento** há três caminhos, todos funcionando:

1. **Digitar** — escrever ou colar uma reclamação/comentário de cada vez, com classificação automática.
2. **Importar planilha (CSV/XLSX)** — subir as reclamações que a empresa já tem exportadas. O sistema reconhece colunas em português/inglês (texto, data, fonte, autor, nota, empresa), mostra uma **prévia** (quantas entram, quantas são duplicadas e quais linhas são ignoradas e por quê), classifica tudo, tira as repetidas e **agrupa as parecidas** em problemas com sugestão de melhoria. Há modelo para baixar na própria tela e um arquivo de exemplo em `docs/exemplo-reclamacoes.csv`.
3. **Print ou foto** — enviar um ou vários prints (Instagram, Google, Reclame Aqui, TikTok, WhatsApp...). O texto é lido da imagem **no próprio navegador** (OCR em português, sem enviar a imagem para servidor nenhum), a pessoa **confere e corrige** antes de salvar, escolhe de onde veio, e aí classifica e agrupa junto com as demais.

![Tela de Monitoramento](docs/screenshots/03-monitoramento.png)

### O servidor (login, empresas e o vigia — `server/`)

Servidor em Node com banco SQLite, sem framework: **cadastro e login de empresa** (senha com hash forte scrypt, sessão em cookie protegido, bloqueio após tentativas erradas), **separação real por empresa** (toda rota de dados exige login e filtra pela empresa — provado em teste automatizado), exportação e exclusão de dados e auditoria (LGPD, ver [`PRIVACIDADE.md`](PRIVACIDADE.md) e [`TERMOS.md`](TERMOS.md)), retenção configurável e o **vigia**: importa planilha/texto pelos mesmos caminhos (dedupe → classificação → agrupamento → alerta de problema novo/grave) e faz **rondas periódicas** nas fontes. Hoje nenhuma fonte real está ligada — cada conector declara o que falta para ligar (aprovação do Google, autorização + revisão da Meta, API paga do Reclame Aqui; TikTok sem API oficial de comentários) e uma fonte simulada, marcada como demonstração, permite testar as rondas. O servidor também entrega a tela pronta, então produto inteiro roda num endereço só. Detalhes: [`server/README.md`](server/README.md); para deixar ligado 24h com HTTPS: [`HOSPEDAGEM.md`](HOSPEDAGEM.md).

## Como executar localmente

Pré-requisito: **Node.js 22.5+** (recomendado 24).

**Só a demonstração pública** (dados fictícios, sem login):

```bash
npm install
npm run dev        # abre em http://localhost:5173
```

**Produto completo, com login e empresas** (tela + servidor):

```bash
npm install
npm run build      # monta a tela em dist/
cd server && npm install && cd ..
npm run server     # abre em http://localhost:8787 — tela e API juntas
```

Abra `http://localhost:8787`, entre com a conta de teste
(`demo@insightagent.local` / `Demo@2026`) ou cadastre sua empresa.
Para desenvolver a tela com login, deixe `npm run server` rodando num
terminal e `npm run dev` em outro — a tela de desenvolvimento conversa
com o servidor automaticamente.

**Com Docker** (do jeito que iria para um servidor 24h):

```bash
docker compose up -d --build   # http://localhost:8787
```

Testes: `npm run typecheck`, `npm run test:e2e` (fluxo completo na
demonstração, 45 verificações), `npm run test:e2e:import` (planilha +
print, 13), `npm run test:server` (servidor: login, isolamento entre
empresas, LGPD e vigia) e `npm run test:e2e:auth` (login na tela, com o
servidor ligado).

### Alternativa sem servidor (arquivo único)

```bash
npm run build:offline
```

Gera `dist-offline/insight-agent.html`, um arquivo único que abre com **duplo clique** no navegador — útil como plano B no dia da apresentação, sem internet nem terminal. Atenção: importação por planilha e leitura de print precisam da versão normal (`npm run dev`, `npm run preview` ou a demonstração no ar), porque carregam bibliotecas separadas.

## Roteiro de demonstração (10 minutos)

1. **Visão geral** — apresente o ciclo ESCUTAR → EXECUTAR, os indicadores e a recomendação do agente.
2. **Monitoramento** — clique em *Adicionar manifestação*, digite por exemplo *“Fiquei horas esperando e ninguém respondeu no chat”* e mostre a prévia de classificação. Depois, *Analisar manifestações*.
3. **Análise inteligente** — abra “Demora no atendimento”: evidências com palavras diferentes agrupadas, gravidade e a separação entre observado, interpretação e hipótese.
4. **Concorrentes** — mostre a tabela comparativa e as lacunas competitivas.
5. **Oportunidades** — matriz impacto x esforço.
6. **Soluções** — selecione uma oportunidade e clique em *Gerar solução estratégica*.
7. **Planos de ação** — abra “Implantação de atendimento automatizado” → *Revisar e autorizar* → marque a confirmação → *Aprovar* → *Executar melhoria (demonstração)*.
8. **Histórico** — tudo registrado.
9. **Relatórios** e **Apresentações** — exporte o PDF e o PPTX; use *Apresentar* para tela cheia.

Para recomeçar do zero: **Configurações → Restaurar dados demonstrativos**.

## Arquitetura

```
┌────────────────────── Interface (React) ──────────────────────┐
│  pages/  →  components/ (layout, ui, charts, domínio)         │
└───────────────────────────┬───────────────────────────────────┘
                            │ useApp()
┌───────────────────────────▼───────────────────────────────────┐
│  store/AppContext — estado, ações, histórico, persistência    │
└───────────────────────────┬───────────────────────────────────┘
                            │
┌───────────────────────────▼───────────────────────────────────┐
│  services/                                                    │
│   aiProvider.ts      interface AnalysisProvider (ponto de     │
│                      troca para LLM/APIs no futuro)           │
│   analysisEngine.ts  sentimento, temas, recorrência,          │
│                      gravidade, indicadores, comparação       │
│   solutionEngine.ts  + playbooks.ts  soluções e planos        │
│   reportService.ts / presentationService.ts / pptxExport.ts   │
│   storage.ts         localStorage (trocável por API REST)     │
└───────────────────────────┬───────────────────────────────────┘
                            │
┌───────────────────────────▼───────────────────────────────────┐
│  data/  catálogo, base de conhecimento, dados demonstrativos  │
└───────────────────────────────────────────────────────────────┘
```

O **motor demonstrativo** é determinístico e local: usa léxicos de sentimento, palavras-chave por tema e uma base de conhecimento com padrões de problemas (expressões diferentes que indicam o mesmo tema). A gravidade é calculada por:

`recorrência (até 4) + impacto no cliente (1–3) + impacto operacional (0,5–1,5) + relevância estratégica (1–3) + 0,4 × registros de prioridade alta`

As telas dependem apenas da interface `AnalysisProvider`; substituir o motor local por um modelo de linguagem real exige implementar essa interface, sem reescrever a interface do usuário.

## Tecnologias

- **React 19** + **TypeScript**
- **Vite** (desenvolvimento e build)
- **Tailwind CSS v4**
- **Lucide Icons** (via `react-icons/lu`)
- **Gráficos SVG próprios** (linha/área, rosca, barras, barras agrupadas, matriz impacto x esforço), sem dependência externa
- **pptxgenjs** para exportação PowerPoint; PDF via impressão do navegador
- **localStorage** para persistência demonstrativa
- Roteamento por hash, sem dependências adicionais

> Observação: a especificação sugeria Recharts. Os gráficos foram implementados como componentes SVG próprios para reduzir dependências e manter o build offline estável; o visual e a interatividade (tooltips, legendas) foram preservados.

## Estrutura de pastas

```
insight-agent/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── public/favicon.svg
├── scripts/build-offline.mjs      # build alternativo (esbuild + Tailwind) → arquivo único
├── docs/screenshots/              # capturas de tela
└── src/
    ├── main.tsx, App.tsx, index.css
    ├── types/                     # tipos de domínio
    ├── data/                      # catálogo, base de conhecimento, seed NovaVia
    ├── services/                  # motor de análise, soluções, relatórios, slides, provedores
    ├── store/                     # AppContext (estado + histórico) e Toasts
    ├── utils/                     # formatação e roteamento
    ├── components/
    │   ├── layout/                # Sidebar, Topbar, navegação
    │   ├── ui/                    # Card, Button, Badge, Modal, campos…
    │   ├── charts/                # gráficos SVG
    │   └── …                      # AnalysisRunner, ManifestationForm, SlideView, domínio
    └── pages/                     # 12 páginas (um módulo cada)
```

## Dados demonstrativos

A aplicação inicia com a empresa fictícia **NovaVia Serviços** (manutenção residencial e predial, segmento *Prestação de serviços*):

- 3 concorrentes fictícios: Orbe Reparos, Prisma Manutenção e Vértice Casa
- 38 manifestações (32 já analisadas e 6 pendentes, para demonstrar a análise): reclamações recorrentes, sugestões, avaliações positivas, falhas de atendimento, problemas de prazo, notícias e movimentos de concorrentes
- 8 problemas identificáveis
- 6 oportunidades
- 4 soluções propostas
- 2 planos de implementação: 1 aguardando autorização e 1 aprovado para execução demonstrativa

Todos os registros são identificados como demonstrativos. Nenhuma avaliação, fonte ou depoimento é atribuído a empresas reais; os links de origem usam domínios `.demo` fictícios.

## Limitações do MVP

- **Sem coleta automática nas plataformas (ainda)**: Google exige aprovação do projeto e autorização da empresa dona do perfil; Instagram/Facebook exigem autorização da conta profissional e, para atender terceiros, revisão da Meta; a API do Reclame Aqui é paga por empresa; o TikTok não oferece API oficial de comentários. Por isso nada é raspado por fora das regras (sem scraping): hoje as reclamações entram por planilha, print/foto ou digitação, e o vigia em `server/` já faz as rondas esperando essas autorizações.
- **Sem modelo de IA externo**: a análise usa regras e base de conhecimento locais. Textos muito diferentes dos padrões conhecidos podem não ser agrupados.
- **Execução simulada**: “executar melhoria” apenas atualiza status e histórico; nada é alterado em sistemas externos, nenhuma mensagem é enviada e nada é publicado.
- **Persistência**: na demonstração pública, os dados fictícios ficam no navegador (localStorage). Com o servidor, há login e separação por empresa em SQLite; para acompanhar críticas novas sozinho, ele precisa de hospedagem 24h (guia em `HOSPEDAGEM.md` — nenhum serviço externo foi contratado por este projeto). Um usuário por empresa por enquanto (sem convites/equipe) e sem recuperação de senha por e-mail.
- **PDF** depende do diálogo de impressão do navegador (“Salvar como PDF”).
- Valores financeiros, notas de concorrentes e indicadores são estimativas demonstrativas.

## Roadmap e integrações futuras

O MVP demonstra o conceito. Integrações externas e execução real fazem parte de versões futuras:

1. **Empresa piloto + hospedagem 24h** (login, separação por empresa, privacidade/LGPD e Docker já prontos; falta escolher onde hospedar e uma empresa piloto).
2. **Conectores de fontes** autorizados, nesta ordem: Google Business Profile (aprovação do projeto + empresa piloto), Instagram/Facebook (autorização + revisão da Meta), Reclame Aqui (API paga), CRM/helpdesk. TikTok só quando houver API oficial de comentários.
3. **Modelos de IA**: classificação semântica com LLM, agrupamento por *embeddings*, redação assistida de soluções e relatórios — implementando `AnalysisProvider`.
4. **Alertas** em tempo real para problemas críticos (o vigia já gera o alerta; falta o canal de aviso, ex.: e-mail/WhatsApp).
5. **Execução real com governança**: integrações com ferramentas de atendimento e gestão de projetos, sempre após aprovação humana, com trilha de auditoria.
6. **Medição de impacto**: comparar indicadores antes e depois de cada melhoria.

---

Projeto acadêmico. Dados, empresas e pessoas são fictícios.
