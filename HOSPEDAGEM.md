# Como deixar o Insight Agent ligado 24h (com HTTPS)

Guia curto, em português simples. Pensa assim: o Insight Agent é uma loja
com um vigia. Para ele ficar aberto o dia todo, ele precisa morar num
computador ligado o tempo todo (um servidor na nuvem ou uma VPS) — não no
seu notebook.

## O caminho mais simples: Docker

Pré-requisito: um servidor (VPS) com Docker instalado e um domínio
apontando para ele (ex.: `app.minhaempresa.com.br`).

```bash
git clone <endereço-do-repositório>
cd insight-agent-analises
docker compose up -d --build
```

Pronto: tela e API sobem juntas na porta 8787, e o banco fica guardado
num volume (`insight-data`), que sobrevive a reinícios. Teste abrindo
`http://SEU-SERVIDOR:8787` e entrando com a conta de demonstração
(ver README).

## HTTPS com proxy reverso (obrigatório para uso real)

Nunca exponha a porta 8787 direto na internet sem HTTPS: a senha e os
dados viajariam sem cadeado. Coloque um "porteiro" na frente — o Caddy é
o mais simples, porque ele busca e renova o certificado sozinho:

```text
# arquivo Caddyfile
app.minhaempresa.com.br {
    reverse_proxy localhost:8787
}
```

```bash
caddy run   # ou instale como serviço do sistema
```

Com o Caddy na frente, o endereço público vira
`https://app.minhaempresa.com.br` com cadeado, e a porta 8787 pode ficar
fechada no firewall (só o Caddy fala com ela). Ligue também
`COOKIE_SECURE=1` no `docker-compose.yml` (ou no ambiente) para o cookie
de sessão só viajar com cadeado.

Se preferir nginx, a ideia é a mesma: um bloco `server` com certificado
(Let's Encrypt via certbot) fazendo `proxy_pass http://127.0.0.1:8787;`
e repassando o cabeçalho `X-Forwarded-Proto`.

## Configuração

As opções estão em `.env.example` (porta, retenção LGPD, validade da
sessão, bloqueio de login, origens permitidas). No Docker, ajuste pelo
`docker-compose.yml` ou por variáveis de ambiente do servidor.

## Backup (não pule)

Tudo mora num arquivo só: o banco SQLite no volume `insight-data`.
Backup = copiar esse arquivo com o servidor parado ou usando o comando
de backup do SQLite:

```bash
docker compose exec insight-agent sh -c "cp /data/insight.db /data/backup-$(date +%F).db"
```

Guarde cópias fora do servidor (outra nuvem, seu computador). Teste a
restauração de vez em quando: backup que nunca foi testado é esperança,
não backup.

## Atualizar

```bash
git pull
docker compose up -d --build
```

O volume com o banco não é apagado na atualização.

## Sem Docker

Também roda direto com Node 22.5+ (recomendado 24):

```bash
npm install && npm run build   # monta a tela em dist/
cd server && npm install
PORT=8787 DB_PATH=/var/lib/insight/insight.db npm start
```

O servidor serve a tela pronta e a API no mesmo endereço. Para manter
ligado após reinício, use o gerenciador de serviços do sistema
(systemd no Linux) ou um gerenciador de processos como o PM2 — e o mesmo
proxy reverso com HTTPS na frente.

## Avisos honestos

- A conta de demonstração vem ligada para teste. Num servidor de cliente
  real, avalie trocar a senha dela ou removê-la do banco.
- Coleta automática (Google/Instagram/Reclame Aqui/TikTok) continua
  desligada até cada plataforma autorizar — hospedar não muda isso.
- Antes de atender clientes pagantes: revise PRIVACIDADE.md e TERMOS.md
  com um advogado e complete os dados da empresa responsável.
