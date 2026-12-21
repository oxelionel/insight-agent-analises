# O servidor do Insight Agent (login, empresas e o vigia)

Pensa assim: o aplicativo que você abre no navegador é a **loja**. Este
servidor é o **porteiro + vigia** atrás dela: confere quem pode entrar
(login por empresa), guarda as reclamações de cada empresa num caderninho
separado (um arquivo SQLite, filtrado por empresa), recebe reclamação nova
por planilha ou texto, classifica, junta as parecidas no mesmo problema e
avisa quando aparece problema novo ou grave. De tempos em tempos ele também
faz uma **ronda**: pergunta a cada fonte ligada "chegou reclamação nova?".

## Como rodar

Precisa do **Node.js 22.5 ou mais novo** (recomendado: Node 24). Na raiz do
projeto, monte a tela uma vez e ligue o servidor:

```bash
npm install && npm run build   # monta a tela em dist/
cd server && npm install && npm start
```

Ele sobe em `http://localhost:8787` servindo **tela e API juntas** — abra
esse endereço e faça login. Conta de teste (dados fictícios):
`demo@insightagent.local` · senha `Demo@2026`. Ou cadastre sua empresa na
própria tela.

Para rodar os testes automáticos (login, isolamento entre empresas, LGPD,
importação e vigia):

```bash
npm test
```

## O que já funciona de verdade

- **Login por empresa**: cadastro, entrar e sair. Senha guardada só como
  hash forte (scrypt), sessão em cookie protegido (httpOnly, SameSite,
  com validade) e bloqueio temporário após tentativas erradas.
- **Separação por empresa de verdade**: toda rota de dados exige login e
  filtra pela empresa do usuário. Teste automatizado prova que a empresa A
  não lê, não altera e não apaga dado da empresa B, e que sem login a
  resposta é 401.
- **Guardar tudo** num arquivo só (`data/insight.db`), sem depender do
  navegador — incluindo os dados da tela (empresa, concorrentes, planos).
- **Importar planilha** (CSV ou XLSX) e **adicionar texto digitado**, com o
  mesmo caminho de sempre: tirar repetidas → classificar → agrupar →
  alertar. **Imagem de print nunca é guardada**: o servidor só aceita o
  texto conferido e recusa qualquer envio com imagem.
- **LGPD na prática**: exportar todos os dados da empresa (JSON/CSV),
  apagar conta e dados, registro de auditoria (quem fez o quê e quando) e
  retenção configurável (apagar manifestações mais antigas que X dias).
- **Rondas automáticas** do vigia (padrão: a cada 60 minutos), com
  histórico. A fonte de demonstração simulada (`DEMO_SOURCE=1`) só
  alimenta a conta demo. É simulação, marcada como demonstração.
- **Cabeçalhos de segurança** e validação de entrada em todas as rotas.

Endereços principais (API) — todos de dados exigem login:

| Endereço | O que faz |
|---|---|
| `POST /api/auth/cadastro` | Cria empresa + usuário e já entra |
| `POST /api/auth/login` / `POST /api/auth/sair` / `GET /api/auth/eu` | Entrar, sair, quem sou eu |
| `GET /api/conectores` | Estado honesto de cada fonte (público, sem dados) |
| `GET/POST /api/manifestacoes`, `PATCH/DELETE /api/manifestacoes/:id` | Reclamações da empresa |
| `GET /api/problemas` · `GET /api/alertas` · `GET /api/verificacoes` | Agrupados, avisos, rondas |
| `POST /api/import/planilha` | `{"csv": "..."}`, `{"xlsxBase64": "..."}` ou `{"rows": [...]}` |
| `GET/PUT /api/estado` | Dados da tela da empresa |
| `GET /api/exportar?formato=json\|csv` | Exporta tudo da empresa (LGPD) |
| `POST /api/privacidade/retencao` | `{"dias": 365}` apaga manifestações antigas |
| `GET /api/auditoria` | Quem fez o quê e quando |
| `DELETE /api/conta` | Apaga conta e dados (confirmação + senha) |
| `POST /api/verificar-agora` | Ronda do vigia na hora |

Configuração: ver `.env.example` na raiz (porta, banco, retenção, sessão,
bloqueio de login, origens permitidas, cookie seguro atrás de HTTPS).
Para hospedar 24h com HTTPS: `HOSPEDAGEM.md` na raiz (Docker incluso).

## O que ainda NÃO funciona (e por quê)

Nenhuma fonte real está coletando hoje. Não é falta de código do vigia — é
autorização de cada plataforma:

- **Google Avaliações:** o Google aprova cada sistema na mão. Precisa de
  uma empresa com perfil verificado e ativo há mais de 60 dias, com site,
  um pedido de acesso aprovado (leva semanas) e a empresa piloto
  autorizando a conta dela.
- **Instagram/Facebook:** só lê comentários da conta profissional da
  própria empresa, com ela autorizando. Para atender outras empresas, a
  Meta exige revisão do aplicativo e verificação da empresa.
- **Reclame Aqui:** a API oficial existe, mas é um produto **pago**,
  contratado por empresa. Precisa contratar e receber as chaves.
- **TikTok:** não existe API oficial de comentários para empresas. Por
  enquanto, TikTok entra por print/foto ou planilha no aplicativo.

Enquanto isso, o caminho que funciona para qualquer empresa é: **exportar
as reclamações que ela já tem e importar a planilha**, ou **mandar prints**
pelo aplicativo. Quando uma autorização sair, o conector daquela fonte
ganha a coleta de verdade e o resto já está pronto.

Limites atuais do servidor: um usuário por empresa (sem convites/equipe),
sem recuperação de senha por e-mail e sem canal de aviso dos alertas
(e-mail/WhatsApp) — o alerta fica registrado no sistema.

## Próximos passos para produto

1. **Hospedagem 24h** com HTTPS e backup (guia pronto em `HOSPEDAGEM.md`;
   falta escolher onde e contratar).
2. **Empresa piloto** que autorize conectar Google/Instagram dela.
3. **Pedidos oficiais em paralelo:** aprovação do Google, revisão da Meta
   e, com cliente pagante, a API do Reclame Aqui.
4. Revisão jurídica de `PRIVACIDADE.md`/`TERMOS.md` antes de cliente
   pagante.
