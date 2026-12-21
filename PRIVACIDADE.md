# Privacidade — Insight Agent

Este documento explica, em português simples, quais dados o Insight Agent
guarda, para quê, e quais são os seus direitos. Ele vale para a versão com
servidor (login por empresa). A demonstração pública, sem servidor, não
manda nada para fora: os dados fictícios ficam só no seu navegador.

> Este é um documento de trabalho do projeto, escrito com honestidade sobre
> o que o sistema faz hoje. Antes de atender clientes pagantes, ele deve ser
> revisado por um advogado e completado com os dados da empresa responsável
> (nome, CNPJ, endereço e contato do encarregado de dados).

## Quem é quem (LGPD)

- **Controlador:** a empresa que usa o Insight Agent e decide coletar as
  manifestações dos clientes dela (reclamações, avaliações, comentários).
  É ela quem tem a relação com essas pessoas e responde pelas decisões
  sobre os dados.
- **Operador:** quem opera o Insight Agent em nome dessa empresa (por
  exemplo, o fornecedor do sistema ou a própria empresa, se ela hospedar
  o servidor). O operador só trata os dados para fazer o sistema funcionar,
  seguindo as instruções do controlador.
- **Titulares:** as pessoas citadas nas manifestações (clientes que
  reclamaram, avaliaram ou comentaram) e os usuários com login.

## Quais dados são guardados

1. **Conta:** nome da empresa, nome e e-mail do usuário e a senha — a senha
   nunca é guardada em texto: fica só um código de verificação forte
   (hash scrypt), que não permite recuperar a senha original.
2. **Manifestações:** o texto da reclamação/comentário, a fonte (Google,
   Instagram etc.), a data, o nome de quem escreveu (se a empresa informar),
   a nota da avaliação e o link, quando houver. Junto vão as classificações
   que o sistema calcula (tema, sentimento, prioridade).
3. **Dados de trabalho da empresa:** cadastro da empresa, concorrentes,
   oportunidades, soluções, planos de ação e histórico de atividades.
4. **Registro de auditoria:** quem fez o quê e quando (entrou, importou,
   exportou, apagou), para a empresa conseguir conferir o uso do sistema.
5. **Sessão de login:** um código temporário no navegador (cookie), com
   prazo de validade. No servidor fica só o código embaralhado (hash).

## O que NÃO é guardado

- **Imagem de print ou foto: nunca.** A leitura do print acontece dentro do
  próprio navegador de quem usa; a imagem não sai do aparelho. O servidor
  só recebe o texto depois que a pessoa confere e confirma — e ele recusa
  qualquer envio que contenha imagem.
- Senha em texto, dados de pagamento e localização não são coletados.

## Como a análise funciona

A classificação (tema, sentimento, agrupamento de reclamações parecidas,
gravidade) é feita por **regras e palavras-chave rodando no próprio
sistema**. Nenhum texto é enviado para inteligência artificial externa nem
para qualquer outro serviço. Se um dia isso mudar, este documento será
atualizado antes, e a empresa controladora será avisada.

## De onde vêm as manifestações

Hoje, só de três caminhos que a própria empresa controla: **digitar**,
**importar planilha** (CSV/XLSX) e **print/foto com conferência**.
A coleta automática em Reclame Aqui, Google, Instagram e TikTok **ainda não
está ligada**: cada plataforma exige autorização/aprovação própria (o Google
aprova o projeto, a Meta revisa o aplicativo, o Reclame Aqui cobra pela API
oficial e o TikTok não oferece API oficial de comentários). Quando uma
fonte for ligada, será só com a autorização da empresa dona da conta.

## Separação por empresa

Cada empresa enxerga apenas os próprios dados. O servidor exige login em
todas as rotas de dados e filtra tudo pela empresa do usuário — isso é
provado por testes automatizados (uma empresa não lê, não altera e não
apaga dado de outra; sem login, o servidor recusa).

## Por quanto tempo os dados ficam

- Enquanto a conta existir, ou até a empresa apagar.
- A empresa pode configurar uma **retenção**: apagar automaticamente
  manifestações mais antigas que X dias (na tela de Configurações ou na
  configuração do servidor).
- Ao apagar a conta, todos os dados da empresa são apagados do servidor.

## Seus direitos (LGPD)

A empresa usuária pode, a qualquer momento, pela própria tela:

- **Exportar todos os dados** (JSON completo ou CSV das manifestações);
- **Apagar a conta e todos os dados** (com confirmação de senha);
- Ver o **registro de auditoria** do uso da conta.

Pessoas citadas nas manifestações podem pedir acesso, correção ou exclusão
dos dados delas à empresa controladora, que é quem coletou. O operador
ajuda a empresa a atender esses pedidos com as ferramentas acima.

## Segurança

Senha com hash forte, sessão com cookie protegido (httpOnly), bloqueio
temporário após tentativas erradas de login, cabeçalhos de segurança,
validação de tudo que entra e isolamento por empresa testado
automaticamente. A conta de demonstração usa dados fictícios e fica
separada das empresas reais. Nenhum sistema é 100% seguro: quem hospedar
deve manter o servidor atualizado, usar HTTPS e fazer backup do banco.

## Mudanças neste documento

Se o sistema passar a coletar algo novo (por exemplo, ligar uma fonte
automática), este documento será atualizado e a mudança será avisada na
tela antes de valer.
