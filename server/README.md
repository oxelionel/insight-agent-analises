# O vigia do Insight Agent (servidor)

Pensa assim: o aplicativo que você abre no navegador é a **loja**. Este servidor é o **vigia** que fica acordado atrás dela: guarda as reclamações num caderninho (um arquivo chamado SQLite), recebe reclamação nova por planilha ou texto, classifica, junta as parecidas no mesmo problema e avisa quando aparece problema novo ou grave. De tempos em tempos ele também faz uma **ronda**: pergunta a cada fonte ligada "chegou reclamação nova?".

## Como rodar

Precisa do **Node.js 22.5 ou mais novo** (recomendado: Node 24). Na pasta do projeto:

```bash
cd server
npm install
npm start
```

Ele sobe em `http://localhost:8787` e já faz a primeira ronda. Para testar se está vivo, abra `http://localhost:8787/api/saude`.

Para rodar os testes automáticos:

```bash
npm test
```

## O que já funciona de verdade

- **Guardar tudo** num arquivo só (`data/insight.db`), sem depender do navegador.
- **Importar planilha** (CSV ou XLSX) e **adicionar texto digitado**, com o mesmo caminho de sempre: tirar repetidas → classificar (sentimento, categoria, tipo, prioridade) → agrupar as parecidas → gerar alerta de problema novo/grave.
- **Rondas automáticas** de tempos em tempos (padrão: a cada 60 minutos), com histórico de cada verificação.
- **Fonte de demonstração simulada** para testar o vigia: rode com `DEMO_SOURCE=1 npm start` e ele "recebe" duas reclamações fictícias por ronda (sem duplicar na ronda seguinte). É simulação, está marcada como demonstração em todo lugar.

Endereços principais (API):

| Endereço | O que faz |
|---|---|
| `GET /api/conectores` | Mostra o estado honesto de cada fonte (o que falta para ligar) |
| `GET /api/manifestacoes` | Lista as reclamações que já entraram |
| `GET /api/problemas` | Reclamações parecidas agrupadas, com gravidade e sugestão de melhoria |
| `GET /api/alertas` | Avisos de problema novo ou grave |
| `GET /api/verificacoes` | Histórico das rondas do vigia |
| `POST /api/manifestacoes` | Adiciona uma reclamação digitada: `{"content": "...", "source": "google", "author": "...", "rating": 1}` |
| `POST /api/import/planilha` | Importa planilha: `{"csv": "..."}`, `{"xlsxBase64": "..."}` ou `{"rows": [...]}` |
| `POST /api/verificar-agora` | Faz uma ronda na hora, sem esperar o relógio |

Configuração (variáveis de ambiente): `PORT` (padrão 8787), `DB_PATH` (padrão `data/insight.db`), `CHECK_INTERVAL_MINUTES` (padrão 60), `DEMO_SOURCE=1` (liga a fonte simulada).

## O que ainda NÃO funciona (e por quê)

Nenhuma fonte real está coletando hoje. Não é falta de código do vigia — é autorização de cada plataforma:

- **Google Avaliações:** o Google aprova cada sistema na mão. Precisa de uma empresa com perfil verificado e ativo há mais de 60 dias, com site, um pedido de acesso aprovado (leva semanas) e a empresa piloto autorizando a conta dela.
- **Instagram/Facebook:** só lê comentários da conta profissional da própria empresa, com ela autorizando. Para atender outras empresas, a Meta exige revisão do aplicativo e verificação da empresa.
- **Reclame Aqui:** a API oficial existe, mas é um produto **pago**, contratado por empresa. Precisa contratar e receber as chaves.
- **TikTok:** não existe API oficial de comentários para empresas. Por enquanto, TikTok entra por print/foto ou planilha no aplicativo.

Enquanto isso, o caminho que funciona para qualquer empresa é: **exportar as reclamações que ela já tem e importar a planilha**, ou **mandar prints** pelo aplicativo. Quando uma autorização sair, o conector daquela fonte ganha a coleta de verdade e o resto (classificar, agrupar, alertar) já está pronto.

## Para virar produto de verdade

1. **Hospedagem 24h:** hoje o vigia roda no seu computador. Para acompanhar crítica nova sozinho, ele precisa morar num servidor ligado o tempo todo (ex.: Render, Railway, Fly.io ou uma VPS), com o banco guardado com backup.
2. **Empresa piloto:** uma empresa que autorize conectar Google/Instagram dela. É com ela que se lê todo o passado e se liga o acompanhamento.
3. **Pedidos oficiais em paralelo:** aprovação do Google, revisão da Meta e, com cliente pagante, a API do Reclame Aqui.
4. **Login e separação por empresa**, política de privacidade e cuidado com a LGPD (reclamação tem nome de pessoa dentro).
