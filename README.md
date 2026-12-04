# WhatsApp Webhook + Painel

Servidor para receber e responder mensagens via API Oficial do WhatsApp (Meta Cloud API),
com um painel web simples para ver conversas, fotos, áudios e responder.

---

## ⚠️ Mapa dos sistemas neste repositório (leia antes de editar)

Este único repositório Git (`meuwhats` no GitHub) hospeda **três coisas
independentes**, cada uma com seu próprio deploy. Não são a mesma aplicação —
só compartilham o histórico do Git:

| Sistema | Pasta | Onde roda | Domínio |
|---|---|---|---|
| **Painel de WhatsApp/Instagram/Telegram** (este README) | raiz (`server.js`, `db.js`, `painel/`...) | **Render** (deploy automático a cada push) | `meuwhats.onrender.com` |
| **Site institucional FelizCred** | `felizcred-site/` | **Vercel**, projeto `meuwhats`, Root Directory = `felizcred-site` | `www.felizcred.com.br` |
| **Cota Certa Seguros** | `cotacerta-seguros/` | **Vercel**, projeto separado `cotacerta-seguros`, Root Directory = `cotacerta-seguros` | `cotacertaseguros.com.br` |

Detalhes de cada site estático ficam em
[`felizcred-site/README.md`](./felizcred-site/README.md) e
[`cotacerta-seguros/README.md`](./cotacerta-seguros/README.md). Regras
importantes pra não misturar:

- **Nenhum dos três compartilha código, banco de dados, variáveis de ambiente
  ou segredos** com os outros — são deploys 100% isolados, só o `git push`
  em `main` é comum a todos (cada um escuta e redeploya sozinho).
- `www.felizcred.com.br/cotacerta/*` (endereço antigo, de quando a Cota
  Certa vivia como subpasta) hoje é só um **redirect 308** pra
  `www.cotacertaseguros.com.br/*` (configurado no `vercel.json` de
  `felizcred-site/`). A pasta `cotacerta-seguros/` **não pode voltar** pra
  dentro de `felizcred-site/` — enquanto ela morou lá, a Vercel servia o
  arquivo estático real antes de checar o redirect, e o redirect nunca era
  alcançado. Todo link/imagem interno dentro de `cotacerta-seguros/` usa
  **caminho relativo** (`img/logo.png`, `cotar/`, `../blog/`) — nunca
  absoluto.
- Editar algo do painel de WhatsApp (este README, `server.js`, `db.js`) nunca
  afeta os sites, e vice-versa.

### 🚨 Se o site felizcred.com.br parecer desatualizado ou com posts "sumidos"

**NÃO é bug de código.** Antes de mexer em qualquer arquivo, confira o DNS —
foi exatamente isso que aconteceu em 13/08/2026: o domínio voltou a resolver
pra hospedagem antiga da Hostinger (servindo uma cópia congelada de 18/07,
com só 32 posts) em vez do Vercel, mesmo com o código/commits todos corretos
e publicados.

**Como confirmar rápido:** `nslookup felizcred.com.br` — se o IP não for
`216.198.79.1` (ou não resolver pro Vercel), é DNS, não código.

**Os registros corretos no Zone Editor da Hostinger** (painel da Hostinger →
domínio `felizcred.com.br` → DNS/Nameservers):

| Tipo | Nome | Valor |
|---|---|---|
| A | `@` | `216.198.79.1` |
| CNAME | `www` | `cname.vercel-dns.com` |

Todos os outros registros daquela tela (MX, os CNAME de `hostingermail-*`,
`brevo*._domainkey`, `autodiscover`, `autoconfig`, o TXT `_dmarc`/SPF/
`brevo-code`, o A de `ftp`) são de **e-mail e verificação**, não mexem no
site — nunca precisam mudar.

⚠️ **Nunca clicar em "Redefinir registros DNS"** no Zone Editor da Hostinger
— esse botão apaga os dois registros customizados acima e volta tudo pro
padrão de hospedagem deles (`ALIAS @` e `CNAME www` apontando pra
`*.cdn.hstgr.net`), causando exatamente esse sumiço. É a causa mais provável
do que aconteceu em 13/08.

Depois de corrigir, confirme no Vercel em **Project → Settings → Domains**:
`felizcred.com.br` e `www.felizcred.com.br` devem aparecer com selo verde
"Valid Configuration" (um selo laranja "DNS Change Recommended" é só
sugestão opcional, não erro — o site funciona normalmente assim).

---

## Funcionalidades

- Recebe mensagens (texto, imagem, áudio, vídeo, documento) via webhook
- Baixa e guarda mídias localmente (pasta `media/`)
- Guarda histórico (conversas e mensagens) no **Turso** (SQLite hospedado, gratuito)
- Painel web em `/painel` (protegido por usuário/senha) para ver conversas e responder,
  com status de conversa (Novo/Em andamento/Resolvido), notas por contato, respostas
  prontas reutilizáveis e busca por texto dentro das mensagens
- Suporta **múltiplos números de WhatsApp Business** ao mesmo tempo, com abas no painel
- Atualiza status de entrega/leitura das mensagens enviadas
- Envio em massa via **Template de Mensagem** (botão 📢 no painel), para contatos que ainda não conversaram
- **Atendimento automático com botões**: menu inicial para conversa nova/inativa há 24h + fluxo de triagem do anúncio de gerente (ver seção abaixo)
- Automações do **Instagram**: resposta automática a comentários, a replies de Story e boas-vindas na primeira DM
- **Publique IV** (aba 🚀 "Publicar" no painel): publica o mesmo conteúdo em Instagram, Facebook, X/Twitter e LinkedIn com um clique — ver [`PUBLIQUE-IV.md`](./PUBLIQUE-IV.md)

⚠️ **Sobre mídias (fotos/áudios/vídeos)**: os arquivos em si ainda ficam só no disco local
do servidor (pasta `media/`), que no plano free do Render não é permanente — podem ser
perdidos se o serviço reiniciar/redeployar. O **texto e os metadados** das conversas,
porém, ficam seguros no Turso, independente de reinícios.

---

## Variáveis de ambiente

| Variável         | Descrição                                              | Padrão               |
|------------------|---------------------------------------------------------|-----------------------|
| `PORT`           | Porta do servidor                                       | `3000`                |
| `VERIFY_TOKEN`   | Token de verificação do webhook (Meta)                  | `meu_token_secreto`  |
| `ACCESS_TOKEN`   | Token de acesso da API do WhatsApp (permanente)         | —                     |
| `PHONE_NUMBER_ID`| ID de um único número (use isso OU `PHONE_NUMBERS_JSON`) | —                     |
| `PHONE_NUMBERS_JSON` | Lista de números em JSON: `[{"id":"123","label":"Principal"},{"id":"456","label":"Outro"}]` | —  |
| `PAINEL_USER`    | Usuário para acessar o painel `/painel`                 | `admin`               |
| `PAINEL_PASS`    | Senha para acessar o painel `/painel`                   | `admin`               |
| `TURSO_DATABASE_URL` | URL do banco no Turso (turso.tech)                  | —                     |
| `TURSO_AUTH_TOKEN`   | Token de autenticação do banco no Turso             | —                     |
| `INSTAGRAM_ACCESS_TOKEN` | Token de acesso da API do Instagram (Graph API) | —                     |
| `INSTAGRAM_ACCOUNT_ID` | ID numérico da conta profissional do Instagram      | —                     |
| `INSTAGRAM_VERIFY_TOKEN` | Token de verificação do webhook do Instagram    | `meu_token_secreto_instagram` |
| `INSTAGRAM_MENU_MESSAGE` | Texto-base do menu de 5 opções (usado como padrão pelas duas variáveis abaixo) | (ver seção Instagram) |
| `INSTAGRAM_COMMENT_REPLY` | Texto enviado por DM ao comentar em um post — sobrescreve o menu se definido | `INSTAGRAM_MENU_MESSAGE` |
| `INSTAGRAM_WELCOME_MESSAGE` | Texto de boas-vindas (primeira DM / reply de story) — sobrescreve o menu se definido | `INSTAGRAM_MENU_MESSAGE` |
| `INSTAGRAM_WHATSAPP_NUMERO` | Número de WhatsApp (formato `55DDDNUMERO`, sem `+`/espaços) usado no link gerado quando o cliente escolhe uma opção do menu | `5547997059353` |
| `META_ADS_ACCESS_TOKEN` | Token de acesso da API de Marketing (campanhas de anúncios) | — |
| `META_AD_ACCOUNT_ID` | ID da conta de anúncios, formato `act_XXXXXXXXX`        | —                     |
| `MCP_ACCESS_TOKEN` | Token que autentica o conector MCP (`/mcp/:token`, ver `mcp.js`) — sem essa variável, a rota fica desativada (404) | — |
| `TELEGRAM_BOT_TOKEN` | Token do bot, gerado pelo @BotFather                        | —                     |
| `TELEGRAM_WEBHOOK_SECRET` | Segredo opcional pra validar que o webhook vem do Telegram | — (sem validação) |
| `TELEGRAM_START_MESSAGE` | Texto enviado ao receber `/start` (com botão de compartilhar contato) | (ver seção Telegram) |
| `TELEGRAM_THANKS_MESSAGE` | Texto enviado depois que o usuário compartilha o contato | (ver seção Telegram) |
| `UNNOTECH_CLIENT_ID` | Credencial da API da Unnotech (originação de crédito FGTS) | — |
| `UNNOTECH_CLIENT_SECRET` | Credencial da API da Unnotech (originação de crédito FGTS) | — |
| `FGTS_FLOW_ID` | ID do WhatsApp Flow de coleta de dados do FGTS, gerado ao publicar o Flow | — |
| `CLT_FLOW_ID` | ID do WhatsApp Flow de coleta de dados do consignado CLT (`flows/clt-cadastro.json`) | — |
| `NOVOSAQUE_API_KEY` | Chave de API da Novo Saque (originação de crédito CLT, 2º banco) | — |
| `NOVOSAQUE_FLOW_ID` | ID do WhatsApp Flow de coleta de dados (`flows/novosaque-clt-cadastro.json`) | — |
| `NOVOSAQUE_BASE_HOST` | Host da API da Novo Saque | `api.novosaque.dev.br` (sandbox) |
| `FACTA_DIRECT` | `true` = o servidor fala direto com a Facta (modo atual; sem ponte nem ngrok) — ver `docs/FACTA-PONTE-LOCAL.md` | — |
| `FACTA_BRIDGE_URL` / `FACTA_BRIDGE_SECRET` | Legado: só usados se `FACTA_DIRECT` não for `true` | — |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | Token de acesso da Página do Facebook (`pages_manage_posts` + `pages_manage_metadata`) | — |
| `FACEBOOK_PAGE_ID` | ID numérico da Página do Facebook | — |
| `TWITTER_API_KEY` / `TWITTER_API_SECRET` | Chaves do App no X Developer Portal | — |
| `TWITTER_ACCESS_TOKEN` / `TWITTER_ACCESS_SECRET` | Token de acesso da conta (gerado no mesmo App) | — |
| `LINKEDIN_ACCESS_TOKEN` | Token OAuth2 do App LinkedIn (escopo `w_member_social` ou `w_organization_social`) | — |
| `LINKEDIN_AUTHOR_URN` | `urn:li:person:XXX` (perfil) ou `urn:li:organization:XXX` (Página da empresa) | — |
| `R2_ENDPOINT` | Endpoint da conta no Cloudflare R2 (Reels em massa, imagens da Agenda e mídia recebida de clientes no painel — ver PUBLIQUE-IV.md) | — |
| `R2_BUCKET` | Nome do bucket do R2 (vídeos a publicar, imagens da Agenda e fotos/áudios/vídeos que os clientes mandam no WhatsApp) | — |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Token de API do R2 (permissão Object Read & Write) | — |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Credencial OAuth do Google Cloud (People API + Calendar API — captura de contato do WhatsApp e agendamento de horário, ver CHAVES-LOCAL.md). **Não configurado em produção ainda (30/09/2026)** — ver "Agendamento de horário real via Google Agenda". | — |
| `FELIZCRED_EMAIL_FROM` / `FELIZCRED_EMAIL_FROM_NOME` | Remetente do e-mail de boas-vindas da Felizcred (usa o mesmo `BREVO_API_KEY`) | `contato@felizcred.com.br` / "Felizcred" |
| `PUBLIC_URL` | URL pública do servidor (usada pelo auto-ping e pra montar a URL do vídeo que o Instagram busca) | `https://meuwhats.onrender.com` |
| `GEMINI_API_KEY` | Chave da API gratuita do Google Gemini (ver `gemini.js`) — lê as últimas mensagens da conversa e sugere etapa do pipeline + campos personalizados no painel ("Sugestão da IA", botão nos Detalhes do contato). Sem essa variável, o botão aparece mas devolve erro "IA não configurada". Gerar grátis, sem cartão, em https://aistudio.google.com/apikey | — |
| `GEMINI_MODEL` | Nome do modelo do Gemini usado na sugestão acima | `gemini-3.8-flash` |

⚠️ Defina `PAINEL_USER`/`PAINEL_PASS` com valores próprios — o painel mostra suas conversas.

### Segurança: nenhum valor de credencial vai neste arquivo

Esta tabela lista só os **nomes** das variáveis — os **valores** ficam exclusivamente em
Render → Environment, nunca no README nem em nenhum arquivo commitado. Isso é intencional:
se um token vazasse no histórico do git, teria que ser revogado e trocado em todo lugar.

Quando uma conversa nova do Claude precisar checar algo que depende de um desses tokens:
- Se já existe uma rota no nosso servidor que faz a chamada por dentro (ex:
  `/painel/api/instagram/diagnostico`, ver seção Instagram), use essa rota — só precisa da
  senha do painel (`PAINEL_USER`/`PAINEL_PASS`), bem menos sensível que os tokens da Meta.
- Se não existe rota pronta e a tarefa realmente exigir uma chamada direta à API da Meta
  (Graph API), é esperado e correto pedir o valor ao usuário naquele momento do jeito que foi
  feito nesta sessão (gerar token novo no painel da Meta, copiar e colar no chat) — **isso não
  é uma falha do sistema de memória, é a forma correta de proceder.**

### Como obter `ACCESS_TOKEN` e `PHONE_NUMBER_ID`

1. No app em developers.facebook.com → **WhatsApp → Configuração da API**
2. `PHONE_NUMBER_ID` aparece nessa mesma tela, junto do número de telefone
3. O token mostrado por padrão lá expira em 24h — para não precisar trocar toda hora,
   gere um **token permanente** (link "Saiba como criar um token permanente" na mesma página),
   que é feito criando um usuário de sistema (System User) no Gerenciador de Negócios

---

## Como adicionar um novo número de WhatsApp Business

Todos os números configurados usam o mesmo `ACCESS_TOKEN` (desde que pertençam à mesma
conta de negócios/WABA). Só é preciso achar o `PHONE_NUMBER_ID` do número novo e atualizar
uma variável de ambiente — nenhuma mudança de código é necessária.

1. **Achar o `PHONE_NUMBER_ID` do número novo**: no Gerenciador do WhatsApp
   (business.facebook.com → Contas do WhatsApp → escolha a conta → aba "Phone numbers"),
   clique no número e veja "Identificação do número de telefone".
2. **Verificar se está `CONNECTED`** na Cloud API (não "Offline"/"Disconnected"). Para checar:
   ```bash
   curl "https://graph.facebook.com/v21.0/{WABA_ID}/phone_numbers?fields=id,display_phone_number,status" \
     -H "Authorization: Bearer {ACCESS_TOKEN}"
   ```
   Se aparecer `"status":"DISCONNECTED"`, o número precisa ser registrado antes de usar:
   ```bash
   # 1. Pede um código por SMS/voz
   curl -X POST "https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/request_code" \
     -H "Authorization: Bearer {ACCESS_TOKEN}" -d "code_method=SMS" -d "language=pt_BR"

   # 2. Confirma o código recebido
   curl -X POST "https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/verify_code" \
     -H "Authorization: Bearer {ACCESS_TOKEN}" -d "code=123456"

   # 3. Registra (pin pode ser qualquer numero de 6 digitos se a verificacao em duas etapas estiver desativada)
   curl -X POST "https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/register" \
     -H "Authorization: Bearer {ACCESS_TOKEN}" -d "messaging_product=whatsapp" -d "pin=123456"
   ```
3. **Inscrever o app para receber webhooks desse WABA** (só precisa fazer uma vez por WABA,
   não por número — se o número novo já é da mesma conta dos outros, pule este passo):
   ```bash
   curl -X POST "https://graph.facebook.com/v21.0/{WABA_ID}/subscribed_apps" \
     -H "Authorization: Bearer {ACCESS_TOKEN}"
   ```
   **Erro visto (Especitá, 09/10/2026):** a tela "Casos de uso" do developers.facebook.com mostrou
   "Assinado" pro WABA mesmo sem estar inscrito de verdade — o ID de WABA exibido lá não batia com
   o ID real da conta no Business Manager (conferir em Contas do WhatsApp → pesquisar o ID). Sintoma:
   mensagem chega no celular (tique duplo) mas nunca aparece no painel, enquanto outro número do
   mesmo app funciona normal. Não dá pra confiar só na UI — rodar o curl acima resolve e é seguro
   repetir mesmo se achar que já está inscrito.
4. **Atualizar a variável `PHONE_NUMBERS_JSON` no Render**, adicionando o novo número à lista:
   ```json
   [
     {"id":"524457590747945","label":"Felizcred (principal)"},
     {"id":"518007084723311","label":"felizcred n"},
     {"id":"NOVO_PHONE_NUMBER_ID","label":"Nome que quiser"}
   ]
   ```
5. Salvar — o Render redeploya automaticamente, e uma nova aba aparece no painel.

---

## Envio em massa (Template de Mensagem)

A API oficial do WhatsApp **não permite texto livre para quem não te escreveu nas últimas 24h**.
Para avisar uma lista de contatos novos (ex: divulgar uma taxa, promoção etc.), é preciso usar
um **Template de Mensagem** pré-aprovado pela Meta.

### 1. Criar o template na Meta

No Gerenciador do WhatsApp (business.facebook.com → Contas do WhatsApp → escolha a conta →
**Modelos de mensagem** → Criar modelo):

- **Categoria**: Marketing (mais barata que Utilidade/Autenticação)
- **Nome**: ex. `aviso_taxa_clt` (sem espaços, minúsculo)
- **Idioma**: Português (BR)
- **Corpo**: ex. `Olá {{1}}! Temos uma novidade para você: a taxa para CLT mudou para 3,98%. Fale com a gente para saber mais.`
- Envie para aprovação (geralmente minutos a algumas horas)

### 2. Usar no painel

1. Escolha a aba do número que vai enviar
2. Clique no botão 📢 (canto superior da lista de conversas)
3. Preencha: nome do template, idioma, o texto do template (com `{{1}}` no lugar do nome —
   isso é só para salvar bonito no histórico, não é enviado de novo) e a lista de contatos,
   um por linha, no formato `telefone,nome` (nome é opcional)
4. Clique em **Enviar** — o sistema manda um a um (com uma pequena pausa entre cada) e mostra
   quantos enviaram com sucesso e quais falharam

⚠️ Cada número de WhatsApp Business tem um **limite diário de mensagens iniciadas** (cresce
conforme a "qualidade"/uso do número — começa em 250/dia). Evite listas gigantes de uma vez só.

### 3. Botões do template abrindo um fluxo automático próprio

Cada template pode ter até 3 botões de resposta rápida. Quando a pessoa clica, a Meta manda
o texto do botão pro webhook — o servidor casa esse texto (sem acento/maiúscula) no mapa
`RESPOSTAS_BOTAO` (`server.js`) e manda a resposta automática correspondente. Opcionalmente,
a entrada pode ter um `passo`, que marca a conversa nesse passo do fluxo pra a próxima
mensagem de texto da pessoa cair num `capturaTexto` dedicado — em vez de ficar solta sem
automação, ou pior, colidir com o fluxo do menu principal.

**Importante**: cada template novo precisa de textos de botão **diferentes** dos já usados
por outros templates. Se dois templates reusassem "QUERO SABER MAIS", não daria pra saber
qual campanha originou o clique — as duas cairiam na mesma resposta.

Exemplo já implementado — template `oferta_consignado_clt` (campanha genérica, **sem
variável nenhuma** — mesma mensagem curta pra toda a lista, categoria Marketing, a mais
barata pra essa conta):

- **Categoria**: Marketing
- **Corpo**: `Olá! 👋 Você pode ter uma condição especial de consignado CLT disponível. Quer saber mais?`
- **Botões**: `QUERO SIMULAR` (leva pro passo `campanha_clt_dados`, que pede nome/CPF/telefone/
  e-mail/data de nascimento e confirma assim que reconhece um CPF na resposta) e
  `NÃO TENHO INTERESSE` (só agradece, sem marcar passo — fluxo termina ali)
- **Contatos no painel**: só `telefone` por linha (sem variável, não precisa de segunda coluna)

Esse template ainda precisa ser criado manualmente no Gerenciador do WhatsApp (passo 1 acima)
e aprovado pela Meta antes do primeiro envio — o código já está pronto esperando por ele.

---

## Atendimento automático com botões (WhatsApp)

Implementado em 06/07/2026 direto no código (`FLUXO_BOTOES` e `menuInicial()` em `server.js`),
usando mensagens interativas da Cloud API (`whatsapp.js` → `sendButtons`, máx. 3 botões por
mensagem, título de botão com até 20 caracteres). Não usa nenhuma ferramenta externa de fluxo.

**Gatilho do menu inicial**: quando um contato manda qualquer mensagem (texto/mídia) e a
conversa é nova **ou** está sem atividade há mais de 24h (`HORAS_INATIVIDADE_MENU`), o servidor
responde com saudação conforme o horário de Brasília ("bom dia/boa tarde/boa noite") e dois
botões. Vale para **todos os números** configurados. Cliques em botão não redisparam o menu.
**Limite de 1 menu a cada 24h por contato**, garantido pela coluna `menu_sent_at` em
`conversations` com UPDATE condicional atômico (`tentarMarcarMenuEnviado` em `db.js`) —
corrige bug de 08/07/2026 em que uma rajada de mensagens (processadas em webhooks paralelos)
disparava um menu para cada mensagem. Tipos `unsupported`/`reaction` não disparam menu.

⚠️ **Arquivado em 12/08/2026, não é mais a entrada padrão** — ver "Funil de Consignado CLT"
logo abaixo pro que está ativo hoje. Fica documentado aqui porque o código continua intacto
(`menuInicialGerenteArquivado()` em `server.js`) pronto pra reativar quando quiser: é só trocar
o que `menuInicial()` retorna pelo conteúdo dessa função arquivada. Os passos `fluxo_gerente`/
`gerente_*`/`fluxo_clt` também continuam no `FLUXO_BOTOES`, então um clique num botão antigo
(de alguém que recebeu essa mensagem antes da troca) ainda funciona normalmente.

Fluxo (cada botão tem um `id` que aponta pro próximo passo em `FLUXO_BOTOES`) —
**reformulado em 11/07/2026** após analisar as conversas do 1º teste A/B:

- **Primeira mensagem** (todo contato novo/inativo 24h): "Olá, {saudação}! Você clicou no
  nosso anúncio voltado para quem trabalha ou já trabalhou como GERENTE ou SUPERVISOR..." →
  botões `TRABALHO/TRABALHEI` / `NUNCA TRABALHEI` (a triagem virou a primeira mensagem; o
  menu antigo `ANÚNCIO GERENTE`/`CONSIGNADO CLT` foi desativado, mas os passos
  `fluxo_gerente`/`fluxo_clt` seguem respondendo a botões antigos)
  - `TRABALHO/TRABALHEI` → pergunta se saiu do cargo há mais de 2 anos →
    - `NÃO PASSOU 2 ANOS` → oferece análise GRATUITA por escritório de advocacia parceiro →
      botão `AUTORIZO` → pede nome e cidade e avisa que o contato virá do (47) 99978-2256
    - `FAZ MAIS DE 2 ANOS` → explica que prescreveu e abre **lista de produtos** (era beco
      sem saída — 8 leads pararam aí no 1º teste)
  - `NUNCA TRABALHEI` → explica que não se aplica e abre a mesma **lista de produtos**
- **Lista de produtos** (`LISTA_PRODUTOS`, mensagem interativa tipo `list` via `sendList` —
  botões comuns só permitem 3 opções, lista permite até 10): CONSIGNADO CLT, CONSIGNADO
  INSS, SAQUE-ANIVERSÁRIO FGTS, CARRO EM GARANTIA, SEGURO VEICULAR → cada escolha
  (`prod_*`) confirma e avisa que um atendente assume.

Depois do fim de cada ramo, quem assume é o atendimento humano pelo painel (não existe
"atribuir conversa" como em ferramentas de fluxo — toda conversa já aparece no painel).
No histórico do painel, as mensagens enviadas com botões mostram os botões como linhas "🔘".

**Lembretes e agenda (11/07/2026)** — para não perder lead sem pagar template depois das 24h:

- Quem responde o **nome/cidade** (passo `gerente_autorizo`) recebe confirmação automática;
  **no fim de semana** ela avisa: *"Na segunda-feira, às 9 horas, o escritório parceiro irá
  enviar uma mensagem explicando como eles irão analisar o seu caso"* (função
  `confirmacaoAgenda()` — em dia útil, mesma mensagem sem o "segunda às 9h").
- Quem **para de responder no meio do fluxo** recebe UM lembrete automático: 20 min no passo
  do nome/cidade ("para entrar na agenda preciso do seu nome e cidade"), 15 min nos demais
  passos ("toque em uma das opções acima"). Exceção de propósito: quem clicou **NUNCA
  TRABALHEI** não recebe lembrete (decisão do usuário).
- Implementação: colunas `fluxo_passo`/`fluxo_passo_at`/`fluxo_lembrete` em `conversations`,
  `setFluxoPasso`/`listarFluxosAguardando`/`tentarMarcarLembreteEnviado` em `db.js` (marcação
  atômica, sem duplicar), `setInterval` de 1 min no `server.js` (`LEMBRETE_MINUTOS`/
  `LEMBRETE_TEXTOS`). Resposta manual pelo painel **cancela** o lembrete pendente daquela
  conversa. ⚠️ No free tier do Render o servidor hiberna sem tráfego — o lembrete pode
  atrasar até o próximo despertar. **Mitigado em 11/07/2026** com auto-ping: o servidor
  chama `GET /ping` (rota pública, sem auth) pela própria URL pública a cada 10 min
  (`PUBLIC_URL`, padrão `https://meuwhats.onrender.com`), o que impede a hibernação
  enquanto o processo estiver de pé. Reforço externo **já configurado em 11/07/2026**:
  monitor no UptimeRobot (conta do usuário, plano grátis), tipo HTTP(s), URL
  `https://meuwhats.onrender.com/ping`, intervalo 5 min, alerta por e-mail — cobre também
  o caso de o serviço já ter dormido por algum motivo e avisa se o servidor cair.

### Funil de Consignado CLT (12/08/2026, reformulado no mesmo dia) — entrada padrão atual do número Felizcred

Substituiu a triagem de gerente (arquivada acima) como `menuInicial()`. Baseado no padrão
real de atendimento manual, analisado a partir de conversas exportadas de leads reais
(pasta local `felizcred-site/logo/chats/`, não versionada — dados de cliente): o atendente
(Felipe) manda um menu numérico em texto puro (não botão), pergunta o tempo de carteira
assinada antes de pedir dados (mínimo aceito nos exemplos reais: 3 meses), e é assim que o
menu real que ele já usa manualmente foi copiado pro código.

- **Primeira mensagem** (`TEXTO_MENU_PRINCIPAL`, texto puro — a pessoa responde digitando
  "1"-"5" ou uma palavra, não clicando em botão, igual acontece de verdade): "Olá, me chamo
  Felipe: escolha uma das opções... 1 - CONSIGNADO CLT / 2 - SEGURO DE CARRO/MOTO /
  3 - EMPRÉSTIMO COM CARRO EM GARANTIA / 4 - FINANCIAR UM VEÍCULO / 5 - SAQUE DO FGTS" + aviso
  do FGTS + telefones + site. Reconhecimento em
  `detectarOpcaoMenuPrincipal`/`handlerMenuPrincipal`: número exato ou palavra-chave — mas
  **exige a mensagem inteira igual à palavra-chave** (`t === chave`, não `.includes()`), tanto
  aqui quanto em `detectarOpcaoMenuInstagram`: mandar só "fgts" aciona, mandar uma frase
  qualquer que contenha "fgts" no meio não aciona mais (mudou 12/08/2026 depois do usuário ver
  a palavra disparando dentro de frases sem intenção clara). Não reconhecer não responde nada
  automático (fica pro atendimento manual, e o lembrete sutil do passo `menu_inicial` continua
  tentando trazer a pessoa de volta).
  - ⚠️ **Bug corrigido 13/08/2026 — opção 5/FGTS não existia**: o aviso "ATENÇÃO: o saque do
    FGTS só pode ser simulado..." já citava FGTS desde sempre, mas nenhuma opção do menu
    tratava a palavra — quem digitasse "fgts" ficava sem resposta nenhuma (reportado pelo
    usuário testando ao vivo). Agora tem opção `5` própria, mesmo texto/fluxo já usado no
    Instagram (autorizar o banco BMS no app do FGTS, depois mandar o CPF — passo `fgts_cpf`,
    `handlerCapturaDadosFgts`, mesmo padrão paciente do CLT: só confirma achando um CPF de
    verdade, resto só reseta o lembrete).
  - ⚠️ **Bug corrigido 13/08/2026 — emoji de teclado não casava com o número**: o menu do
    Instagram manda os números como emoji "1️⃣ 2️⃣ 3️⃣..." (dígito + variation selector +
    combining enclosing keycap, 3 caracteres). Quem tocasse nesse emoji em vez de digitar "1"
    no teclado normal nunca tinha resposta — `normalizarTexto` só tirava acentos (faixa
    U+0300-036F), não esses dois caracteres invisíveis extras, então a comparação `t === "1"`
    sempre falhava pra quem usasse o emoji. `REGEX_ACENTOS` agora também remove
    variation selector (U+FE0E/U+FE0F) e combining enclosing keycap (U+20E3) — corrige nos
    dois canais (WhatsApp e Instagram usam a mesma `normalizarTexto`).
  - **Opção 1 (CLT)** → "Para simular o consignado CLT, precisa ter no mínimo 3 meses de
    carteira assinada..." com botões `3 MESES OU MAIS` / `MENOS DE 3 MESES` (passo
    `clt_pergunta_tempo`, esses dois continuam sendo botão de verdade, não texto).
    - `3 MESES OU MAIS` (`clt_3mais`) → pede nome completo, CPF, telefone, e-mail e data de
      nascimento numa mensagem só. `handlerCapturaDadosClt` só confirma e libera pro
      atendimento humano se achar um **CPF de verdade** na resposta (`REGEX_CPF`) — sem
      isso, **não reclama na hora**: só reafirma o passo (reseta o relógio do lembrete) e
      espera quieto, porque a pessoa pode estar mandando os 5 dados aos poucos, em mensagens
      separadas (nome numa, CPF em outra...). Só cobra de volta depois de ficar um tempo sem
      novidade nenhuma (`LEMBRETE_TEXTOS.clt_3mais`, 15 min). Antes disso ser corrigido, o bot
      confirmava QUALQUER texto como "dados recebidos" (bug real visto em teste: respondeu
      "Fgts" no meio do fluxo e o bot deu como recebida a simulação completa) e reclamava
      "não consegui identificar seu CPF" a cada mensagem parcial — os dois foram corrigidos
      no mesmo dia.
    - `MENOS DE 3 MESES` (`clt_menos3`) → explica o requisito, orienta a conferir a data de
      admissão no app da Carteira de Trabalho Digital, convida a voltar quando completar 3
      meses. **Terminal** — não pede dados, não tem lembrete de continuação.
  - **Opção 2 (seguro de carro/moto)** → confirmação padrão (`PRODUTO_CONFIRMACAO`) e passa
    pro atendimento humano — sem fluxo próprio ainda.
  - **Opções 3 e 4 (carro em garantia / financiamento)** → cada uma manda seu requisito
    (garantia: sem restrição no SPC/Serasa **e** carro não pode estar alienado; financiamento:
    sem restrição no SPC/Serasa) seguido da mesma lista de documentos (`DOCUMENTOS_VEICULO`):
    foto do documento do veículo (CRLV), endereço completo, profissão e renda, foto do
    documento pessoal (RG/CNH), e-mail. `handlerCapturaDadosCarroGarantia`/
    `handlerCapturaDadosFinanciamento` usam o mesmo padrão paciente do CLT, mas o sinal de
    "dados completos" é achar um **e-mail** na mensagem (`REGEX_EMAIL`) em vez de CPF — não
    têm CPF pedido, e-mail é o único campo com formato reconhecível na lista. ⚠️ Foto do
    documento não dispara nada automaticamente (captura de texto só roda pra mensagem de
    texto) — fica visível no histórico do painel pro Felipe conferir manualmente.

**Fora do horário comercial** (`horarioComercialCotaCerta()` — mesma janela usada pela Cota
Certa, seg-sex 9h-18h/sáb até 12h, reaproveitada porque é a mesma equipe): em vez do menu, a
primeira mensagem vira um aviso pedindo pra escrever de novo dentro do horário — não faz
sentido abrir o funil se não tem ninguém pra rodar a simulação de crédito depois. A
confirmação de dados recebidos (`confirmarDadosRecebidos`, reaproveitada pelos 3 funis)
também ganha esse aviso (`avisoForaHorarioCotaCerta()`) quando cai fora do horário, pra não
prometer resposta rápida à toa.

⚠️ **Bug corrigido 13/08/2026 — lembrete cobrando uma opção que nunca foi mostrada**: fora do
horário, `menuInicial()` manda só o aviso "estamos fora do horário", não o menu numérico —
mas o código marcava o passo como `menu_inicial` do mesmo jeito de quem recebeu o menu de
verdade, então minutos depois o lembrete sutil mandava "responda com o número da opção que te
mandei ali em cima" pra alguém que nunca recebeu opção nenhuma. Reportado pelo usuário
testando com um cliente real (Mario). `menuInicial()` agora devolve `foraDeHorario: true`
quando cai nesse caso, e os dois lugares que chamam `menuInicial()` (mensagem nova e palavra
"menu") só marcam o passo `menu_inicial` quando **não** é esse caso — fora do horário o passo
fica `null`, sem lembrete nenhum.

**Lembretes ("gancho") são sutis e só disparam pra quem parou no meio de uma resposta
automática** — se o Felipe já respondeu manualmente pelo painel, `setFluxoPasso(...null)`
zera o passo e cancela qualquer lembrete pendente daquela conversa (mesmo mecanismo de
sempre, ver "Lembretes e agenda" acima). Passos: `menu_inicial` (15 min, "responda com
o número da opção"), `clt_pergunta_tempo` (15 min), `clt_3mais` (15 min), `carro_garantia_dados`
(15 min), `financiamento_dados` (15 min), `fgts_cpf` (15 min).

**O que fica de fora de propósito** (evidenciado nas conversas analisadas, mas não
automatizável com o que existe hoje): a simulação de crédito de verdade é feita pelo Felipe
operando o portal de um banco parceiro (C6 ou Facta) em tempo real — manda SMS de 6 dígitos
ou link de autorização, o cliente responde na hora, o código expira em ~2 min. Não existe
integração/API dessa consulta no código; é atendimento manual a partir da captura de dados.
A mensagem de proposta final também segue um padrão (várias opções de parcela + aviso fixo
de taxa de R$95 só se aprovado + documentos pra fechar) mas ainda não virou resposta pronta
no painel — candidato natural pra próxima melhoria, usando a funcionalidade que já existe em
⚡ Respostas prontas.

### Fluxo por número — Cota Certa Seguros (30/07/2026)

O número da **Cota Certa** (`phone_number_id` `1337870802740904`, WhatsApp `5547996103804`,
WABA "Cotacerta seguros" `959964999950985`; até 21/09/2026 era o "felizcred n", ID antigo
`518007084723311`, movido pra fugir da linha de crédito do ManyChat que bloqueava forma de
pagamento)
tem seu **próprio fluxo**, diferente do fluxo padrão (FGTS/gerente) acima. Mecanismo:
`FLUXOS_POR_NUMERO` mapeia `businessNumberId → objeto de fluxo` (`menuInicial`, `fluxoBotoes`,
`lembreteMinutos`, `lembreteTextos`, `capturaTexto`); `getFluxo(businessNumberId)` cai no
fluxo padrão (`FLUXO_FELIZCRED`) pra qualquer número não mapeado. Toda a lógica de roteamento
em `processarEntry` usa o objeto retornado por `getFluxo`, então adicionar um novo número com
fluxo próprio é só acrescentar uma entrada em `FLUXOS_POR_NUMERO`.

O fluxo da Cota Certa (`FLUXO_COTACERTA`) tem duas entradas:

- **Veio do site** (`cotacerta-seguros/`): o botão "Cotar agora" e o popup de callback
  montam um link `wa.me/5547996103804?text=...` com o texto já pronto ("Olá! Quero cotar..."
  ou "Olá! Quero receber uma ligação..."). O servidor reconhece esses prefixos
  (`REGEX_SITE_COTACAO`/`REGEX_SITE_CALLBACK`) e responde confirmando o recebimento, **sem**
  mandar o menu — a mensagem já contém tudo (produto, dados do veículo etc.), só falta o
  atendimento humano assumir pelo painel.
- **Mensagem direta** (contato novo ou inativo há 24h, sem vir do site): recebe o menu
  (`menuInicialCotaCerta`, mensagem tipo `list` — 4 opções não cabem nos 3 botões da API) com
  Seguro Auto, Seguro de Vida, Outros seguros e Consórcio. Só o **Auto** tem um fluxo de
  perguntas completo (é o produto principal): tipo de veículo → modelo/ano/placa (texto livre)
  → financiado? → uso do veículo → CEP + renovação (texto livre) → encerra avisando que um
  especialista vai assumir. Vida/Consórcio/Outros só confirmam e já passam pro humano.

⚠️ Se o número do WhatsApp da Cota Certa mudar, atualizar `COTACERTA_NUMBER_ID` em `server.js`
**e também** o `WA_NUM`/links `wa.me` em todo `cotacerta-seguros/` (home, `/cotar`,
blog) — são duas coisas independentes que precisam apontar pro mesmo número.

### Fluxo por número — Ciahot (16/08/2026)

Número do negócio **Ciahot** (site de anúncios classificados na região do Vale — negócio
diferente da Felizcred/Cota Certa, `phone_number_id` `1264737673394463`, confirmar em
`/painel/api/numbers` se o número mudar). Diferente dos outros fluxos, **não é um menu** —
é uma sequência linear disparada por campanha de Marketing:

1. Broadcast do painel manda o template aprovado (ex.: `bom_dia`, "Olá, boa tarde!") pro
   número/lista de leads.
2. Quando a pessoa responde qualquer coisa, o fluxo espera **15 segundos** e manda a
   apresentação ("Espero que esteja bem! Meu nome é Felipe, aqui é do escritório do site
   CIAHOT..."), depois o objetivo em mensagem separada ("Nosso objetivo é criar anúncios
   premium..."), e só então a oferta.
3. A oferta (anúncio grátis no site) vem com **dois botões de resposta rápida** — "Conhecer
   site" e "No momento não" — e, em mensagem separada, um terceiro botão "Falar com
   atendimento". "Conhecer site" é botão de resposta (não link direto) de propósito: assim
   ele cabe ao lado de "No momento não" na mesma mensagem (a API não deixa misturar botão de
   link com botão de resposta) **e** o clique gera webhook normal, então dá pra saber que a
   pessoa clicou sem precisar de link de rastreio próprio.
4. Clique em **"Conhecer site"** → manda o link de verdade numa mensagem própria (aí sim como
   botão de link `cta_url`, sozinho). **2 minutos** depois, manda a oferta com selo **VIP**
   ("Fazer anúncio" / "No momento não") — via o mesmo verificador de fluxos parados que manda
   o lembrete de 17min (não um `setTimeout` solto: sobrevive a redeploy/reinício no meio da
   espera, que é como o `setTimeout` original falhou silenciosamente num teste).
5. Clique em **"No momento não"** (na oferta inicial) → confirma e encerra a automação.
6. Clique em **"Falar com atendimento"** → responde "Aguarde, em breve irei te responder." e
   encerra a automação (humano assume pelo painel).
7. Se ninguém tocar em nenhum botão em **17 minutos**, manda um lembrete único: "O site
   CIAHOT pode gerar mais contatos pra você...". **E só** — diferente dos outros fluxos
   (Felizcred/Cota Certa), Ciahot **não** manda o segundo aviso de "ainda por aí?" perto das
   24h de silêncio (`FLUXO_CIAHOT.semAvisoJanela = true`, checado no verificador de janela de
   24h em `server.js`) — decisão explícita do usuário pra não insistir depois que a pessoa já
   ignorou o primeiro toque.
8. Na oferta VIP, "Fazer anúncio" → manda o link do formulário (`ciahot.com.br/anunciar/`,
   botão de link) +, em mensagem separada, botão "Anúncio concluído!". Ao concluir, confirma
   e pede pra salvar o contato + e-mail de suporte (`contato@ciahot.com.br`). "No momento não"
   só confirma e encerra.

Implementado com `FLUXO_CIAHOT.aoIniciar` (função assíncrona) no lugar de `menuInicial` —
`dispararInicioFluxo` (usado tanto na reabertura por "menu" quanto no disparo automático por
inatividade) chama `aoIniciar` quando ele existe, em vez do menu síncrono padrão. Botão de
link novo: `wa.sendCtaUrl` em `whatsapp.js`, e `enviarRespostaAutomatica` ganhou um 6º
parâmetro opcional `cta: { buttonText, url }`. Entradas de `fluxoBotoes` também podem ser uma
função (em vez do formato declarativo `{texto, botoes, lista}`) quando o passo precisa mandar
mais de uma mensagem ou lógica própria — ver `handlerCiahotVisitarSite`/`handlerCiahotAnuncioSim`.
O verificador de fluxos parados também ganhou esse mesmo suporte a handler-função
(`lembreteHandlers`, ao lado de `lembreteMinutos`/`lembreteTextos`) pra lembretes que
precisam mandar botões, não só texto — ver `handlerLembreteCiahotVip`.

### Fluxo por número — Campanha CLT (20/08/2026)

Número **"Campanha CLT"** no painel = **"Correspondente bancario"** (+55 47 9274-7368) no
Business Manager, `phone_number_id` `1335976862924566` (`CAMPANHA_CLT_NUMBER_ID`). Mesmo
espírito do Ciahot — fluxo linear disparado por campanha de Marketing (template simples tipo
"Olá, bom dia!"/"Olá, boa tarde!", sem botão embutido), **não** o menu padrão do
`FLUXO_FELIZCRED`. Dispara pra qualquer template usado nesse número (não amarrado a um nome
de template específico — o gatilho é a pessoa responder, ver `getFluxo`/`FLUXOS_POR_NUMERO`).

1. Cliente responde o template → espera **4 segundos** → manda a apresentação ("Meu nome é
   Felipe e sou consultor de vendas na FelizCred...") com botão de link **"Conhecer site"**
   (`www.felizcred.com.br`), seguida da proposta ("...CONSIGNADO CLT APROVADA, com o primeiro
   desconto somente daqui a 60 dias") com botões **"Simulação"** / **"Não desejo"**.
2. **"Não desejo"** → confirma e encerra.
3. **"Simulação"** → pede os mesmos 5 dados do resto do funil CLT (nome, CPF, telefone,
   e-mail, nascimento — `REGEX_CPF` detecta conclusão, funciona tanto numa mensagem só quanto
   espalhado em várias). Ao detectar CPF, espera **4 segundos** e confirma
   (`confirmarDadosRecebidos`, mesma função reaproveitada do funil CLT original).
4. Sem resposta em **7 minutos** depois de "Simulação" → 1 lembrete sutil perguntando se ficou
   com dúvida, com botão **"Estou com dúvidas"** → clicar reaproveita
   `confirmarEncaminhamentoHumano` (mesma msg de "já vou te colocar com um atendente").
5. Sem `manter_janela`/`semAvisoJanela: true` — mesmo padrão do Ciahot, sem o segundo aviso de
   "ainda por aí?" perto das 24h.

Não usa `RESPOSTAS_BOTAO["quero simular"]` (o funil de campanha antigo, `passo:
"campanha_clt_dados"`) — aquele é pra quando o TEMPLATE aprovado já vem com botão de resposta
embutido (clique de botão de template); este aqui é pra template só-texto, resposta livre do
cliente que dispara a sequência.

### Campanhas agendadas e teste A/B da Campanha CLT (21/09/2026)

- **A/B por telefone** (`escolherVarianteCampanhaCLT`): último dígito **par → variante 1**
  (`iniciarFluxoIndicacaoFGTS`), **ímpar → variante 2** (`iniciarFluxoIndicacaoFGTSV2`). Mensagem 1
  igual; mensagem 2, pergunta do ponto e passo final diferem. A 2ª mensagem da variante 2 começa com
  o título em negrito "Uma coisa no seu FGTS pode ter passado despercebido por anos."
- **Fila de envios** (tabela `broadcast_agendado`, ver "Horário exato por contato" acima):
  Campanha CLT = 39 clientes, seg-sex, 09:00/10:36/12:12/13:48/15:24 (`bomdia` antes do meio-dia,
  `boatarde` depois), 22/09 a 01/10. Ciahot = 55 contatos, seg-sex,
  13:00/14:25/15:50/17:15/18:40/20:05 com `bom_dia`, 21/09 a 02/10.
- **Cobrança por WABA:** a WABA "felizcred n" antiga segue presa à linha de crédito do ManyChat;
  o número da Cota Certa foi movido pra WABA própria "Cotacerta seguros" (ver seção da Cota Certa).
- Endpoints admin novos: `POST /painel/api/template-criar/:businessId` (cria template de texto
  simples na WABA do número) e `GET /painel/api/templates/:id?todos=1` (inclui pendentes).

### Número principal migrado (25/09/2026)

O número **+55 47 9686-4687** ("Felizcred correspondente bancario", rótulo "Felizcred
(principal)" no painel) estava sozinho na WABA "felizcred n" (`423932854146884`), que segue
presa à linha de crédito do ManyChat — mesma causa raiz da migração da Cota Certa (ver
"Como resolver: 'forma de pagamento válida'" mais abaixo). Diferente da Cota Certa, dessa vez
o número foi movido **direto pra dentro da WABA que já existe do Campanha CLT**
(`1430846515482269`, "Correspondente bancario"), em vez de nascer numa conta nova — como essa
WABA já tinha pagamento, webhook inscrito e o usuário de sistema `bot-webhook` com acesso, não
precisou repetir nenhum desses passos, só registrar o número na Cloud API
(`POST /painel/api/registrar-numero/:id`, PIN 483920).

**Novo `phone_number_id`: `1265497659990803`** (era `524457590747945`). `PHONE_NUMBERS_JSON`
no Render e o `id` correspondente devem refletir esse valor. Sem lógica de fluxo travada nesse
ID no código (usa o fluxo padrão `FLUXO_FELIZCRED`), então a troca é só no `PHONE_NUMBERS_JSON`
— nenhuma mudança em `server.js`. Conversas antigas continuam no banco vinculadas ao ID velho;
não migradas automaticamente pro ID novo.

### Fluxo "Amigo indicou" — só no número principal (25/09/2026)

Template `amigo_indicou` ("Oi, tudo bem? um amigo indic...", Marketing) disparado pro número
**Felizcred principal** (`FELIZCRED_PRINCIPAL_NUMBER_ID`, `1265497659990803`, o mesmo migrado
acima) — pedido explícito do usuário: **só nesse número, sem mexer em nada da Campanha CLT**.

Diferença de arquitetura importante em relação aos outros fluxos de campanha (Ciahot, Campanha
CLT): esses dois números só recebem tráfego de campanha (nunca orgânico), então dava pra
simplesmente mapear `FLUXOS_POR_NUMERO[id] → fluxo`. O número principal recebe campanha **e**
tráfego orgânico/anúncio o dia todo (menu padrão `FLUXO_FELIZCRED`) — colocá-lo em
`FLUXOS_POR_NUMERO` trocaria o menu de TODO MUNDO, não só de quem veio da campanha. Solução:
`getFluxo` (agora `async`) consulta `db.recebeuTemplate(phone, businessNumberId, "amigo_indicou")`
— só quem já recebeu esse template alguma vez (sticky, sem limite de dias) cai no
`FLUXO_AMIGO_INDICOU`; todo o resto continua no menu padrão. Broadcast desse template deve ir
**sem** `bodyPreview` (deixa gravar `[template] amigo_indicou` no body da mensagem, que é o que
essa checagem casa via `LIKE`).

Roteiro: apresentação ("Meu nome é Felipe, fiz o crédito do trabalhador pra um colega seu...")
→ oferta com 3 botões **DESEJO SIMULAR** / **CONHECER A EMPRESA** / **BLOQUEAR**. Simular pede
os 5 dados de sempre (nome/CPF/telefone/e-mail/nascimento, detecta CPF pra confirmar — mesmo
padrão paciente multi-mensagem do resto do CLT). Conhecer a empresa manda o link do site como
botão `cta_url` numa mensagem separada (API não deixa misturar botão de link com botão de
resposta — mesmo motivo do "Visitar site" do Ciahot). Bloquear marca opt-out permanente
(`PASSO_OPTOUT_BLOQUEADO`). Sem lembrete de silêncio (`semAvisoJanela: true`).

Depois que a pessoa manda os 5 dados (detecta pelo CPF), a confirmação é diferente da genérica
do resto do CLT: **"Certo! Agora é só aguardar um minuto."** (+ aviso de fora do horário
comercial, se for o caso) — `confirmarDadosRecebidos` ganhou um 5º parâmetro opcional
`textoConfirmacao` pra isso, sem mudar o texto padrão dos outros fluxos que já usam essa função.

### Fluxo "FGTS via anúncio do Instagram" — também só no número principal (25/09/2026)

Quando o usuário impulsiona um post do Instagram sobre FGTS, quem clica no botão do anúncio e
manda a mensagem padrão ("Olá! Posso ter mais informações sobre isso?") chega no webhook com um
campo `referral` (Meta anexa isso automaticamente em clique de anúncio/post — `source_type`,
`headline`, `body`, `ctwa_clid` etc., **não é nada que a gente dispara**, diferente do
`amigo_indicou` acima). Pedido do usuário: pra esse caso, **pular o menu padrão inteiro** (as 5
opções) — a pessoa já veio querendo falar de FGTS, não faz sentido perguntar de novo.

Detecção em `processarEntry`: `msg.referral` presente + `"fgts"` no `headline` ou no `body`
(`REGEX_FGTS_ANUNCIO`, case-insensitive) — **só** no número principal
(`FELIZCRED_PRINCIPAL_NUMBER_ID`). Todo `referral` recebido nesse número é logado no Render
(`📣 Referral recebido...`) mesmo quando não bate "fgts", pra conferir os campos reais que a
Meta manda se algum anúncio não disparar o fluxo como esperado.

Roteiro (`FLUXO_FGTS_ANUNCIO`, sem `menuInicial`, iniciado direto por `iniciarFluxoFgtsAnuncio`,
não pelo mecanismo padrão de conversa inativa): "Olá, me chamo Felipe e vou dar continuidade no
seu atendimento! Para simular o saque do seu FGTS, você precisa autorizar o BMS no app do
FGTS." com 1 botão **JÁ AUTORIZEI** → "Certo! Agora me informa o CPF pra eu poder simular."
→ detecta CPF (mesmo padrão paciente de sempre) → "Agora é só aguardar o atendimento, por
favor." e limpa o `fluxo_passo`.

Diferente do Amigo Indicou (sticky por template recebido), esse fluxo é **sticky por
`fluxo_passo`**: `getFluxo` (que agora recebe um 3º parâmetro opcional, o `fluxo_passo` atual,
pra evitar uma consulta a mais quando o chamador já tem a conversa em mãos) manda pro
`FLUXO_FGTS_ANUNCIO` sempre que o passo salvo começar com `"fgtsad_"` — não depende de nenhum
template, já que aqui a pessoa nunca recebeu uma mensagem nossa antes de escrever.

### Atalho "fgts"/"saque" a qualquer momento + correção BMS → J17 (25/09/2026)

Bug: digitar "fgts" como PRIMEIRA mensagem (contato novo) mandava o menu padrão inteiro — a
detecção de "fgts" (`detectarOpcaoMenuPrincipal`) só rodava depois que o menu já tinha sido
enviado uma vez (via `capturaTexto[menu_inicial]`). Corrigido: mesmo padrão da palavra-chave
"menu" (funciona a qualquer momento, não só depois do menu) — `iniciarFluxoFgtsMenu` foi
extraído da opção "5" do `handlerMenuPrincipal` pra poder ser chamado direto de
`processarEntry` quando `fluxo === FLUXO_FELIZCRED` e a mensagem for exatamente "fgts"/"saque".

Também corrigido o texto: pedia pra "autorizar o banco BMS" no app do FGTS, mas o que aparece
de verdade pro cliente autorizar lá é **"J17"** (confirmado pelo usuário, é a tabela comercial
"UNNO - FGTS J17 - ÔNIX" da comissão) — trocado nos 3 lugares que tinham esse texto: menu
principal (`iniciarFluxoFgtsMenu`), Instagram (`INSTAGRAM_OPCOES_MENU`) e o lembrete de
silêncio do passo `fgts_cpf`. `FLUXO_FGTS_ANUNCIO` (seção acima) já nasceu certo, com "J17".

### Originação automática de FGTS via Unnotech (25/09/2026)

Depois que o CPF é capturado — **só pelo menu padrão e pelo fluxo do anúncio**, os 2 pontos de
entrada que chamam `iniciarOriginacaoFgts` — o pedido passa a ser processado de verdade:
simulação, formulário de dados (WhatsApp Flow), aceite da oferta, assinatura e acompanhamento
até o pagamento, sem humano no meio. **O Instagram fica de fora** (correção feita na revisão
final: a spec original assumia, errado, que o DM do Instagram convergia pro mesmo lugar — na
prática é um caminho totalmente separado, `processarEntryInstagram`, que continua só mandando
"dados recebidos" pro atendimento manual; WhatsApp Flow também não existe como recurso dentro do
Instagram, então unificar isso exigiria uma solução diferente, não só reaproveitar código). Ver
a spec completa em `docs/superpowers/specs/2026-09-25-fgts-unnotech-design.md` e o plano de
implementação em `docs/superpowers/plans/2026-09-25-fgts-unnotech.md`.

**Módulo `unnotech.js`** — cliente puro da API pública da Unnotech (parceiro
`LEV INTERMEDIACAO DE NEGOCIOS LTDA`, tabela comercial **J17/ÔNIX** — qualquer oferta de outro
banco na cotação é ignorada). **Tabela `fgts_origination`** (banco) guarda cada solicitação em
andamento. Um verificador (`setInterval`, 30s) consulta o status periodicamente e avança a
conversa — todo o estado fica no banco, sobrevive a redeploy no meio de uma solicitação.

**Credenciais** (variáveis de ambiente no Render, nunca commitadas):
- `UNNOTECH_CLIENT_ID` / `UNNOTECH_CLIENT_SECRET` — gerados no portal da Unnotech
  (app.unnotech.com.br → Configurações → Integrações → API keys; exige usuário no perfil
  **MARTER-CORBAN**).
- `FGTS_FLOW_ID` — ID do WhatsApp Flow de coleta de dados (`flows/fgts-cadastro.json`),
  gerado ao publicar o Flow no WhatsApp Manager → Flows.

**Formulário de dados**: WhatsApp Flow nativo (`flows/fgts-cadastro.json`) em 4 telas — dados
pessoais, documento (RG), endereço e forma de desembolso. PIX só aceita chave = CPF do próprio
tomador (regra da Unnotech), então a chave nunca é perguntada — é sempre o CPF já capturado no
início. Estado civil, escolaridade e órgão emissor vêm pré-preenchidos (Solteiro/Ensino
Médio/SSP) e editáveis — decisão explícita do usuário, aceitando o risco de sair errado se não
for o caso do cliente. A versão atual **não** autopreenche o CEP (fica pra uma fase seguinte,
com endpoint criptografado do Flow — ver spec).

### Originação automática de consignado CLT via Unnotech (26/09/2026) — EM STANDBY

Mesma ideia do FGTS acima (tabela própria + verificador de 30s), mas o CLT tem 3 portões que o
FGTS não tem: autorização do trabalhador (assinatura de um termo, fora do nosso controle),
consulta de margem por vínculo empregatício, e escolha entre "valor da parcela" ou "valor que
quero receber" antes de simular. Ver a spec completa em
`docs/superpowers/specs/2026-09-26-clt-unnotech-design.md`.

**Ainda desligado de propósito** — a constante `CLT_ORIGINATION_ATIVO` no topo do bloco CLT em
`server.js` está `false`. Enquanto isso, clicar em "3 MESES OU MAIS" continua se comportando
exatamente como antes (pede os 5 dados em texto livre, atendimento humano). **Para ativar**,
depois que a Unnotech liberar a credencial de produção (mesma pendência de permissão
MARTER-CORBAN que já bloqueia o FGTS):
1. Confirme que `UNNOTECH_CLIENT_ID`/`UNNOTECH_CLIENT_SECRET` são válidos.
2. Publique `flows/clt-cadastro.json` no WhatsApp Manager → Flows e configure `CLT_FLOW_ID`.
3. Troque `CLT_ORIGINATION_ATIVO` para `true` em `server.js` e faça o deploy.

**Diferente do FGTS, não há restrição de banco** — a Unnotech já devolve as ofertas de
consignado ordenadas pela melhor condição (`net_amount` decrescente), então a automação aceita
a primeira oferta elegível de qualquer bancarizadora parceira, sem filtrar por `source`.
`CONTRACT_REJECTED` também não é tratado como erro terminal aqui: a doc da Unnotech é explícita
que aceitar outra oferta do mesmo menu volta pra contratação — a automação tenta a próxima
oferta em cache automaticamente, sem pedir nada de novo ao cliente, e só escala pro atendimento
humano se o menu inteiro for recusado.

**Formulário de dados**: WhatsApp Flow nativo (`flows/clt-cadastro.json`), mesma estrutura de 4
telas do FGTS, com 2 campos extras opcionais (e-mail/telefone do RH) na última tela. Mesmas
regras de PIX=CPF e pré-preenchimento (Solteiro/Ensino Médio/SSP) do FGTS.

### Originação automática de consignado CLT via Novo Saque (01/10/2026) — EM STANDBY

2º banco integrado, **independente** da Unnotech acima (tabela própria `novosaque_origination`,
cliente próprio `novosaque.js`, verificador próprio) — a Unnotech continua intacta e em standby
esperando a credencial dela. Fluxo mais enxuto: só o CPF abre a simulação (sem e-mail antes), e
não tem portão de "escolher vínculo"/"escolher base de simulação" — a 1ª simulação já sai
pronta sozinha depois da autorização. Testado **ponta a ponta contra o sandbox real da Novo
Saque** (não só mockado) — ver `docs/superpowers/specs/2026-10-01-novosaque-clt-design.md`
pros achados completos (inclui 2 divergências reais entre a doc deles e a API, e um bug
pré-existente de migração que essa sessão corrigiu de quebra).

**Ainda desligado de propósito** — `NOVOSAQUE_ORIGINATION_ATIVO` no topo do bloco Novo Saque em
`server.js` está `false`. A entrada fica no botão "Simulação" do fluxo `FLUXO_CAMPANHA_CLT`
(número Campanha CLT) — que por sua vez **também está arquivado hoje** (esse número roda a
campanha ativa de Indicação FGTS → horas extras no lugar). São 2 decisões separadas de
propósito: ligar a automação não reativa sozinho o pitch de CLT nesse número.

O WhatsApp Flow já está **publicado** (01/10/2026) na WABA da Campanha CLT (`1430846515482269`),
nome "Novo Saque - Cadastro CLT", `NOVOSAQUE_FLOW_ID=1120560537215917`. No JSON publicado, a
visibilidade condicional de campo (`visible` com comparação `${form.x} == 'y'`) não passou na
validação da versão 7.3 do schema (erro "Expected property 'visible' to be of type 'boolean'") —
em vez de decifrar a sintaxe nova, os campos de PIX e de conta bancária ficaram todos visíveis
ao mesmo tempo na tela "Como receber" (ambos opcionais, sem quebrar o envio); é só uma questão de
UX, não bloqueia nada. `flows/novosaque-clt-cadastro.json` no repo já reflete essa versão
publicada (version 7.3, com `__example__` em cada campo de `data`, sem `init-value` em Dropdown).
**Para ativar de verdade**, depois de ter uma chave de produção:
1. Configure `NOVOSAQUE_API_KEY` (e `NOVOSAQUE_BASE_HOST` se for produção, não sandbox) no Render.
2. `NOVOSAQUE_FLOW_ID=1120560537215917` (já publicado, só falta configurar a env var no Render).
3. Troque `NOVOSAQUE_ORIGINATION_ATIVO` para `true` em `server.js`.
4. Decida separadamente se quer reativar `FLUXO_CAMPANHA_CLT` (reatribuir
   `FLUXOS_POR_NUMERO`/a checagem de `CAMPANHA_CLT_NUMBER_ID` em `getFluxo`) ou conectar essa
   automação em outra entrada.

### Atendimento 100% pelo site — painel do cliente (24/10/2026)

O WhatsApp só manda uma mensagem curta com o botão **"Abrir meu painel"** (`linkChatConsignado` → `https://www.felizcred.com.br/minha-simulacao/?novo=CLT|FGTS&wa=...`). Todo o atendimento acontece em `felizcred-site/minha-simulacao/` (index.html, painel.css, painel.js), falando com `/site-chat/conversations/:id/clt/:ação` do `server.js`.

- **CLT**: Facta primeiro (`abrirSimulacaoFactaClt`); se a Facta não libera (ou o cliente toca em "Tentar com outros bancos"), abre o consignado da **Unnotech** (`site-unnotech.js`, mesma conversa, `provider="unnotech"`).
- **FGTS**: só Unnotech (`fgts-start` → `fgts-requote`). O cliente autoriza os 3 bancos no app do FGTS (J17 e 2 BMP). Sem disponibilidade, o painel oferece o CLT com o mesmo CPF (`switch-clt`).
- **Regras de oferta** (Facta e Unnotech): nenhuma oferta com seguro (só se não houver outra); ordem por comissão (`COMISSAO_FACTA`, `COMISSAO_UNNO`); maior prazo + 24x.
- **Horário**: seg–sex 9–18h, sáb 9–12h; fora disso o painel convida a chamar a partir das 9h.
- **Retomada**: template `felizcred_site_retomada_v2` (marketing, 3 botões) + e-mail Brevo; avisos de proposta usam os templates utility aprovados `felizcred_clt_proposta_em_analise`, `_concluida` e `felizcred_clt_contrato_nao_finalizado`.
- **Variáveis novas no Render**: `FACTA_DIRECT`, `FACTA_USERNAME/PASSWORD`, `FACTA_LOGIN_CERTIFICADO` (login do certificado, ex. `1234` ou `1234_nome`), `FACTA_PROPOSAL_ENABLED=true`, `UNNOTECH_CLIENT_ID/SECRET` (o `user_uuid` é resolvido sozinho por `/users`; `UNNOTECH_USER_UUID` opcional), `RETOMADA_SITE_WHATSAPP_ATIVA`, `RETOMADA_SITE_TEMPLATE`.
- **Retomada por WhatsApp DESLIGADA** (24/10/2026, decisão do dono): os dois jobs (`enviarRetomadasSiteWhatsapp` e `enviarLembreteSiteWhatsapp`) só rodam com `RETOMADA_SITE_WHATSAPP_ATIVA=true`. A retomada hoje é só por e-mail (`enviarRetomadasDoSite`, 2h–48h sem escrever, `EMAIL_RETOMADA_ATIVA=true`).
- **Segundo lembrete**: 22h–72h após a 1ª retomada, só para quem não respondeu nada, o modelo `felizcred_site_lembrete_v1` (botão de link "Abrir meu painel"); só sai depois de aprovado na Meta. Job `enviarLembreteSiteWhatsapp`.
- **Painel**: ao voltar, mostra por 12 s a faixa "Você parou em: …". Resposta do WhatsApp após "Quero continuar" sempre traz o botão do painel (no máx. 1 a cada 10 min).
- **Funil**: `GET /painel/api/site/funil?dias=7` — eventos, etapa atual das conversas (e paradas há +30 min) e motivos de saída.
- **Diagnóstico** (basic auth do painel): `/painel/api/ambiente/teste` (quais variáveis existem, sem valores secretos), `/painel/api/unnotech/teste`, `/versao` (commit publicado).
- **Testes**: `node tests/site-unnotech.cjs`.

### Aviso de horário comercial (31/07/2026)

Toda mensagem automática que promete "um especialista vai te chamar" na Cota Certa
(`respostaSiteCotacao`, `respostaSiteCallback`, fim do fluxo Auto, Vida, Consórcio, Outros,
Falar com atendimento, e o lembrete de manter a janela aberta às 20h) agora anexa um aviso
quando enviada **fora do horário comercial**, gerado por `avisoForaHorarioCotaCerta()`:

- **Horário assumido** (não confirmado com o usuário — ajustar em
  `horarioComercialCotaCerta()` se for diferente na prática): seg-sex 9h-18h, sábado 9h-12h,
  domingo fechado.
- **Fora do horário num dia de semana normal**: aviso simples dizendo que a resposta foi
  automática e que um especialista fala assim que abrir o expediente.
- **Sábado depois do meio-dia ou domingo** (o próximo expediente, segunda de manhã, fica a
  mais de 24h de distância): aviso reforçado, avisando que o atendimento só volta segunda e
  pedindo pra mandar um "oi" nesse dia caso a conversa feche — porque a janela de resposta
  livre do WhatsApp fecha 24h após a última mensagem do cliente, e sem isso a empresa
  precisaria pagar por um template pra reabrir.
- Implementação: `texto` nos passos terminais de `FLUXO_BOTOES_COTACERTA` (e em
  `LEMBRETE_TEXTOS_COTACERTA.manter_janela`) virou função em vez de string fixa, resolvida na
  hora do envio (`typeof passo.texto === "function" ? passo.texto() : passo.texto`) — assim
  o aviso reflete o horário real de quando a mensagem sai, não de quando o servidor subiu.

### Captura de lead por e-mail (01/08/2026)

O formulário de cotação (`cotacerta-seguros/cotar/index.html`) e o popup de callback só
montavam um link `wa.me` — se a pessoa preenchia tudo mas não clicava pra abrir o WhatsApp, o
lead se perdia. Agora, ao clicar em "Quero receber no WhatsApp" ou "Quero receber uma ligação",
o formulário também dispara (fire-and-forget, não bloqueia o fluxo) um `POST` pra
`https://meuwhats.onrender.com/cotacerta/lead` com os dados preenchidos.

- **Servidor** (`server.js`, rota `POST /cotacerta/lead`, pública/CORS liberado pra qualquer
  origem — é só um formulário de entrada, sem dado sensível de saída): salva o lead na tabela
  `cotacerta_leads` (`db.js` → `salvarLeadCotaCerta`/`listarLeadsCotaCerta`, sem UI no painel
  ainda, consulta é via script/SQL direto por enquanto) **e** manda um e-mail de aviso pro time
  via API do Brevo (`email.js` → `notificarLeadCotaCerta`, usa `https` puro, sem SDK).
- **Domínio de e-mail**: `cotacertaseguros.com.br` foi autenticado no Brevo em 01/08/2026
  (SPF mesclado com o Hostinger, DKIM 1 e 2 do Brevo, DMARC com `rua=mailto:contato@...`) —
  necessário pra `contato@cotacertaseguros.com.br` conseguir mandar e-mail transacional sem
  cair em spam.
- **Variáveis de ambiente necessárias no Render** (ver `CHAVES-LOCAL.md` — precisam ser geradas
  manualmente no painel do Brevo, não dá pra automatizar): `BREVO_API_KEY`, `LEAD_EMAIL_TO`
  (pra onde o aviso é mandado) e, opcionalmente, `BREVO_EMAIL_FROM`/`BREVO_EMAIL_FROM_NOME`
  (default `contato@cotacertaseguros.com.br` / "Cota Certa Seguros"). Sem `BREVO_API_KEY` o
  envio de e-mail falha silenciosamente (só loga erro) mas o lead **continua sendo salvo** no
  banco — o `try/catch` em volta do e-mail não bloqueia o `try/catch` em volta do save.

### Sincronização automática com o Google Contatos (19/10/2026)

A cada mensagem recebida no WhatsApp (`sincronizarContatoGoogle` em `server.js`, fire-and-forget):
telefone **já salvo** no Google → o nome do Google vira o nome da conversa no painel (todos os
canais do mesmo telefone); telefone **não salvo** → é criado no Google (nome do perfil do
WhatsApp, ou só o número). Comparação por DDD + últimos 8 dígitos (`chaveTelefone` em `google.js`,
tolera DDI 55 e o 9º dígito). Lista completa paginada, em cache de memória por 10 min. **Ciahot
fica de fora** (outro negócio). Sem `GOOGLE_CLIENT_ID/SECRET` + autorização feita, não faz nada.
Botão **Sincronizar Google** na tela Contatos (`POST /painel/api/google/sincronizar`): aplica o
nome do Google nas conversas antigas e, se confirmado, salva no Google (até 300 por vez) quem já
escreveu e não está lá. O nome do Google sobrescreve o do perfil do WhatsApp a cada mensagem.

### Captura de contato do WhatsApp → Google Contacts + boas-vindas (24/08/2026)

Os funis automáticos do WhatsApp que pedem "nome, CPF, telefone, e-mail" numa mensagem só (CLT,
carro em garantia, financiamento — ver `FLUXO_BOTOES`/`LEMBRETE_TEXTOS` em `server.js`) agora,
ao reconhecer um e-mail na mensagem que fecha os dados, disparam em paralelo ao atendimento
humano (fire-and-forget, nunca atrasa a resposta automática pro cliente):

- **Cria o contato no Google Contacts** (nome já vinha do perfil do WhatsApp, telefone é o
  próprio número da conversa) via `google.js` (People API, `https` puro, sem SDK — mesmo estilo
  de `r2.js`/`email.js`). Exige autorização OAuth 1x, feita pelo usuário — ver `CHAVES-LOCAL.md`
  → "Google Contacts (People API)" pro passo a passo e as rotas
  `GET /painel/api/google/autorizar` / `GET /painel/api/google/callback`. Sem
  `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` configurados (ou sem a autorização feita), essa
  etapa só loga erro — não bloqueia nada.
- **Manda um e-mail de boas-vindas da Felizcred** via Brevo (`email.js` →
  `enviarBoasVindasFelizcred`, mesma API já usada pra Cota Certa, mas remetente próprio —
  `contato@felizcred.com.br` por padrão, configurável via `FELIZCRED_EMAIL_FROM`/
  `FELIZCRED_EMAIL_FROM_NOME`).
- **Ponto único de integração**: `confirmarDadosRecebidos(de, businessNumberId, corpo, prefixo)`
  em `server.js` — reaproveitado por todos os funis que já chamavam essa função, não precisou
  duplicar lógica em cada um. `conversations.contato_salvo_em` marca que já tentamos, pra não
  duplicar contato/e-mail se a mesma pessoa completar mais de um funil depois.
- **Prefixo por produto no nome do Google Contacts** (ex. `CLT - João Silva`, `GARANTIA - Maria`,
  `FINANC - ...`, `FGTS - ...`): como Felizcred (empréstimo) e Cota Certa (seguro) salvam
  contato na MESMA conta Google, o prefixo é só pra dar pra diferenciar de qual funil veio cada
  um. Só aparece no Google — o e-mail de boas-vindas continua saudando pelo nome puro.
- **Cota Certa é diferente**: o lead do formulário do site (`POST /cotacerta/lead`) também cria
  contato no Google (prefixo `SEG -`), mas **não** dispara e-mail de boas-vindas da Felizcred —
  só o aviso interno pro time que já existia (`notificarLeadCotaCerta`). O formulário manda o
  WhatsApp sem código de país (`(11) 99999-9999`), então o servidor completa com `55` na frente
  antes de mandar pro Google.

---

## Automações do Instagram

Três automações via webhook nativo da Meta (sem polling), rodando no mesmo servidor:

| Automação | Quando dispara | Mensagem |
|---|---|---|
| Comentário → DM | Qualquer comentário em uma foto/post | menu de 5 opções (`INSTAGRAM_MENU_MESSAGE`, ver abaixo) |
| Reply de Story → DM | Alguém responde a um Story | mesmo menu |
| Primeira DM → Boas-vindas | Primeira mensagem direta de alguém (controle via tabela `instagram_dm_contacts`) | mesmo menu |

⚠️ **Não existe webhook de "curtida" nem de "novo seguidor"** na API do Instagram (Meta não
expõe esses eventos, só `comments`, `messages`, `mentions`, `story_insights` etc. — não é
limitação do código, é da plataforma). Por isso "primeira DM" funciona como o proxy prático de
"seguiu e chamou" — a grande maioria de quem segue acaba mandando mensagem (pelo botão do
anúncio, pelo link da bio, etc.). Curtida isolada sem comentário/DM não dispara nada.

### Menu de 5 opções (18/07/2026, fluxo próprio por opção desde 12/08/2026)

Pedido do usuário: quem interage manda a mesma mensagem com um menu de produtos; ao responder
com o número ou o nome da opção, cada uma tem seu próprio comportamento
(`INSTAGRAM_OPCOES_MENU` em `server.js`):

| Opção | Resposta | Depois |
|---|---|---|
| 1️⃣ Seguro de veículo | Direciona pro site `cotacertaseguros.com.br` (formulário → atendimento) | Encerra ali |
| 2️⃣ Consignado CLT | Explica o requisito (3 meses de carteira assinada) e pede nome, CPF, nascimento, e-mail e telefone | Espera a pessoa mandar os dados |
| 3️⃣ Saque do FGTS | Pede pra autorizar o banco **BMS** no app do FGTS e mandar o CPF | Espera a pessoa mandar o CPF |
| 4️⃣ Empréstimo com carro em garantia | Link `wa.me` já com o texto preenchido | Continua no WhatsApp |
| 5️⃣ Financiamento de veículo | Link `wa.me` já com o texto preenchido | Continua no WhatsApp |

Opções 2 e 3 usam captura de dados: a próxima mensagem da pessoa (qualquer texto) é tratada
como os dados pedidos — o bot responde `INSTAGRAM_DADOS_RECEBIDOS_MESSAGE` ("Recebemos seus
dados, aguarde o atendimento") e a partir daí o atendimento é manual, pelo histórico já visível
na aba Instagram de 💬 Conversas (não há validação de CPF/e-mail, só captura o texto cru).
Implementado reaproveitando as MESMAS colunas `fluxo_passo`/`fluxo_passo_at` que o WhatsApp já
usa em `conversations` (a tabela é compartilhada, `business_number_id = "instagram"`) — mesmo
padrão de `capturaTexto` do fluxo do WhatsApp, só que sem um dispatcher por passo (só dois
passos possíveis: `"consignado_clt"` e `"saque_fgts"`).

Opções 4 e 5 continuam mandando um link `wa.me` já com o texto preenchido, levando direto pra
conversa no WhatsApp (`INSTAGRAM_WHATSAPP_NUMERO`, padrão `5547997059353`).

A palavra-chave **"menu"** reabre o menu inicial a qualquer momento (mesmo pra quem já foi
saudado antes, ou está no meio de uma captura de dados — não cancela a captura em andamento,
só reenvia o menu).

Texto padrão (`INSTAGRAM_MENU_MESSAGE`, usado tanto no comentário quanto na boas-vindas):

> Olá! 😊 Seja muito bem-vindo(a)!
>
> Podemos te ajudar com atendimento pessoal e sem burocracia. Somos correspondente bancário e trabalhamos com as melhores instituições do mercado.
>
> Escolha abaixo o que você procura que já te chamamos no WhatsApp:
>
> 1️⃣ 🚗 Seguro de veículo
> 2️⃣ 💼 Consignado CLT
> 3️⃣ 💰 Saque do FGTS
> 4️⃣ 🔑 Empréstimo com carro em garantia
> 5️⃣ 🚙 Financiamento de veículo
>
> É só responder com o número ou o nome da opção que a gente continua por lá! 📲

Reconhecimento da resposta (`detectarOpcaoMenuInstagram` em `server.js`): aceita o número
(`1`–`5`) ou uma palavra-chave por opção (`seguro`, `clt`/`consignado`, `fgts`/`saque`,
`garantia`, `financiamento`), sem diferenciar maiúscula/acento — inclusive dentro de uma frase
solta ("quero simular o FGTS" reconhece `fgts`). Se não reconhecer nem estiver no meio de uma
captura de dados, não responde nada automaticamente (fica pro atendimento manual no painel).
Ao reconhecer, cada opção responde o texto da tabela acima (só 4️⃣/5️⃣ ainda mandam o link
`wa.me`, ex.: `https://wa.me/5547997059353?text=Olá%2C%20vim%20do%20Instagram%20e%20quero%20saber%20sobre%20{produto}`).

Cada texto (menu e mensagem de comentário) pode ser sobrescrito por variável de ambiente
(`INSTAGRAM_MENU_MESSAGE`, `INSTAGRAM_COMMENT_REPLY`, `INSTAGRAM_WELCOME_MESSAGE`) sem precisar
mudar código — as duas últimas caem no texto do menu se não forem definidas. As respostas das
opções 1-3 e a de dados recebidos ainda não têm variável de ambiente própria (ficam só no
código, em `INSTAGRAM_OPCOES_MENU`/`INSTAGRAM_DADOS_RECEBIDOS_MESSAGE`).

⚠️ **Ainda não testado em produção** — implementado e com sintaxe validada (`node --check`)
nesta sessão, mas precisa de um deploy + teste real (comentar num post e responder "3", por
exemplo) para confirmar o comportamento ponta a ponta.

### Como conseguir as credenciais (caminho oficial, sem risco de banimento)

Usamos a **API do Instagram com Login do Instagram** (`graph.instagram.com`), o fluxo mais novo
da Meta — direto na conta profissional, sem precisar de Página do Facebook.

1. A conta do Instagram precisa ser **Profissional** (Criador ou Empresa).
2. No app em developers.facebook.com → **Casos de uso → API do Instagram → "Configuração da
   API com login do Instagram"** (atenção: existe uma aba parecida "...com login do Facebook",
   que é outro fluxo, não é essa).
3. Passo 1 da tela: clique **"Add all required permissions"** (adiciona `instagram_business_basic`,
   `instagram_business_manage_messages`, `instagram_business_manage_comments`). Adicione manualmente
   também `instagram_business_content_publish` e `instagram_business_manage_insights` em
   **Permissões e recursos** (não vêm no botão automático).
4. Passo 2: em **Funções do app → Funções → Adicionar pessoas**, adicione a própria conta do
   Instagram (e qualquer conta de teste) com a função **"Testador"** (a opção "Testador do
   Instagram" é de uma API antiga/diferente — não usar). A conta convidada precisa aceitar o
   convite pelo Instagram → Central de Contas → **Conexões de apps**.
5. Ainda no passo 2, clique **"Adicionar conta"** para gerar o `INSTAGRAM_ACCESS_TOKEN`.
6. Passo 3: configure o webhook — **URL de Callback**: `https://SEU_DOMINIO/webhook/instagram`,
   **Token de Verificação**: o mesmo valor de `INSTAGRAM_VERIFY_TOKEN`.
7. **Inscrever a conta nos campos do webhook** (passo que não aparece na UI, só via API —
   sem isso nada chega no servidor):
   ```bash
   curl -X POST "https://graph.instagram.com/v21.0/{INSTAGRAM_ACCOUNT_ID}/subscribed_apps" \
     -d "subscribed_fields=comments,messages" \
     -d "access_token={INSTAGRAM_ACCESS_TOKEN}"
   ```
8. Para achar o `INSTAGRAM_ACCOUNT_ID`:
   ```bash
   curl "https://graph.instagram.com/v21.0/me?fields=id,username&access_token={INSTAGRAM_ACCESS_TOKEN}"
   ```
9. Defina no Render: `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_VERIFY_TOKEN`.

⚠️ **Limitação conhecida**: mesmo com tudo configurado certo (inscrição confirmada, testadores
aceitos, webhook validado), comentários/DMs de contas reais **não chegam** no servidor enquanto
o app estiver em modo de desenvolvimento (Acesso Padrão) — confirmado testando exaustivamente
(ver seção abaixo). Isso só é liberado depois que a Meta aprova o **Acesso Avançado** via
Análise do App. Não é bug do código.

---

## Automações do Telegram (captação de contatos)

Bot do Telegram (Bot API, grátis, sem aprovação de negócio) usado só pra captar leads —
não tem histórico de conversa no painel como o WhatsApp/Instagram, só a lista de contatos
captados (tela **📨 Telegram**).

Fluxo:
1. Alguém abre o bot (link direto `t.me/seubot` ou com parâmetro de origem
   `t.me/seubot?start=campanha123`, útil pra saber de qual anúncio/campanha veio) e aperta **Start**.
2. O servidor responde com `TELEGRAM_START_MESSAGE` e um botão nativo "Compartilhar meu contato".
3. Ao tocar no botão, o Telegram entrega o telefone direto (sem o usuário digitar nada) — o
   servidor salva em `telegram_contacts` (telefone, nome, username, chat_id, parâmetro de
   origem) e responde com `TELEGRAM_THANKS_MESSAGE`.

### Como configurar

1. Crie o bot conversando com **@BotFather** no Telegram: `/newbot` → escolha um nome e um
   username terminado em `bot` → ele devolve o `TELEGRAM_BOT_TOKEN`.
2. Defina `TELEGRAM_BOT_TOKEN` no Render (e `TELEGRAM_WEBHOOK_SECRET` se quiser, qualquer
   string aleatória — usada só para o Telegram provar que a requisição é dele mesmo).
3. Registre o webhook (uma vez só, depois do deploy — troque `{TELEGRAM_BOT_TOKEN}` e
   `{TELEGRAM_WEBHOOK_SECRET}` pelos valores reais, e `SEU_DOMINIO` pela URL do Render):
   ```bash
   curl -X POST "https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/setWebhook" \
     -d "url=https://SEU_DOMINIO/webhook/telegram" \
     -d "secret_token={TELEGRAM_WEBHOOK_SECRET}"
   ```
4. Teste abrindo `t.me/seubot` e apertando Start — o contato deve aparecer na aba 📨 Telegram
   do painel.

⚠️ Diferente do WhatsApp/Instagram, o bot **nunca pode iniciar conversa** com quem nunca apertou
Start — a captação sempre depende de um clique inicial (anúncio, link na bio, QR code etc.),
não dá pra mandar mensagem pra uma lista de contatos existente.

---

## Geração de leads via LinkedIn — tentado e descartado (20/07/2026)

Usuário pediu leads via LinkedIn (filtro de cargo + sinal de quem saiu/mudou de emprego). Foi
implementada uma aba **🔗 LinkedIn** no painel pra cadastro manual dos leads (cargo, empresa,
e-mail público, link do perfil) com fila priorizando quem ainda não tinha e-mail checado — mas
o usuário decidiu não seguir com esse canal e pediu pra **remover** a aba (removida nesse mesmo
dia; sem tabela/rotas/UI no código atual).

**Decisão que vale manter mesmo sem a feature**: em nenhum momento foi construído (nem deve ser,
se o assunto voltar) um bot/scraper que faça login e navegue no LinkedIn automaticamente — viola
os Termos de Uso independente do plano (grátis, trial do Sales Navigator ou pago) ou do ritmo
(o usuário chegou a pedir throttling a "10 por dia" pra tentar ficar embaixo do radar de
detecção — recusado, throttling não torna a automação permitida, só mais difícil de detectar).
Se um pedido futuro reabrir esse tema, os caminhos legítimos discutidos foram: busca salva +
alerta nativo do Sales Navigator (feature própria do LinkedIn, não bot), `#opentowork` como
sinal gratuito de intenção, e — só pra descoberta/enriquecimento fora do LinkedIn — script de
Google Custom Search (`site:linkedin.com/in "cargo"`) e Hunter.io, nenhum dos dois implementado.

---

## Status da Análise do App (Instagram) — onde paramos

**Atualização (18/07/2026): APROVADA — automações do Instagram funcionando para contas reais.**
App FELIZCRED publicado (tela **Publicar** do developers.facebook.com mostra "Publicado").
Rodado `GET /painel/api/instagram/diagnostico` nesse dia e os três testes vieram `ok:true`:
`basic` (`@felizcred`), `manage_comments` (leu comentários do último post) e `manage_messages`
(leu 25 conversas reais). Ou seja, as 3 automações da tabela acima (comentário → DM, reply de
story → DM, primeira DM → boas-vindas) estão ativas de verdade, sem precisar mais de conta
testadora. As pendências de configuração do item 5 abaixo (ícone do app, nome de exibição)
podem não ter sido resolvidas — não foram checadas nesse teste, só o acesso via API.

**Atualização (26/06/2026): CORRIGIDO — a Análise ainda está PENDENTE, não foi aprovada.**
Uma anotação anterior nesta sessão dizia "aprovada" por engano (confusão entre "enviado" e
"aprovado"). O alerta real do App Dashboard (aba **Alertas**) mostra: *"Análise do app: O app
foi enviado e está com a análise pendente"* — status **Normal**, enviado ontem. Ou seja, ainda
esperando a decisão da Meta sobre `instagram_business_basic` + `instagram_business_manage_messages`
(a primeira leva enviada). `manage_comments`, `content_publish` e `manage_insights` continuam
sem ter sido submetidas (ver próximos passos).

**Descoberta importante**: o status de Acesso Avançado por permissão **não é exposto pela
Graph API** — testado gerando um App Access Token (com App ID + Secret) e chamando
`/{app-id}/permissions`, que retorna vazio. Isso só aparece na tela
**Casos de uso → API do Instagram → Permissões e recursos** do App Dashboard — só o usuário
consegue ver isso, não tem como confirmar por API. Por isso a rota de diagnóstico abaixo (que
testa o *comportamento real* da API, não o *status declarado*) é o caminho mais confiável pra
uma conversa nova confirmar progresso sem depender de prints.

### Como checar isso SEM precisar de token nem acesso ao painel da Meta

O servidor já guarda `INSTAGRAM_ACCESS_TOKEN` como variável de ambiente no Render — uma
conversa nova não precisa que o usuário repasse token nenhum pra testar se a Análise liberou
o acesso de verdade. Existe uma rota de diagnóstico pronta pra isso:

```bash
curl -u USUARIO_DO_PAINEL:SENHA_DO_PAINEL https://SEU_DOMINIO/painel/api/instagram/diagnostico
```

Ela tenta, na hora, ler o perfil (`basic`), os comentários do último post
(`manage_comments`) e as conversas (`manage_messages`) usando o token real do servidor, e
devolve `{ ok: true/false, detalhe }` pra cada um. Se `manage_comments`/`manage_messages`
vierem `ok:false` com erro de permissão, a Análise ainda não cobriu isso (ou não propagou).
Se vierem `ok:true` com dados reais, a liberação funcionou — **não precisa mais pedir token a
ninguém pra confirmar isso**.

⚠️ Pedir ao usuário a credencial do painel (usuário/senha do Basic Auth) quando for rodar esse
comando — ela não deve ficar escrita aqui nem em nenhum arquivo do repositório.

### Próximos passos (em ordem) — começar por aqui na próxima conversa

0. Checar a aba **Alertas** do App Dashboard (onde saiu o print "análise pendente") — se já
   tiver virado aprovação/rejeição, pedir ao usuário pra mandar o texto/print novo antes de
   continuar.
1. Rodar o diagnóstico acima. Isso substitui ter que abrir o painel da Meta manualmente pra
   conferir "Permissões e recursos" — funciona mesmo com a Análise ainda pendente (testa
   acesso real, não o status declarado).
2. Se `manage_comments`/`manage_messages` ainda derem `ok:false`: aí sim é preciso o **usuário**
   (não o Claude — não temos acesso à tela) ir em **Casos de uso → API do Instagram →
   Permissões e recursos** conferir se o contador de "chamada de API obrigatória" já fechou
   "1 de 1", e se sim, submeter uma segunda Análise só com as permissões que faltam
   (`instagram_business_manage_comments`, `instagram_business_content_publish`,
   `instagram_business_manage_insights`).
3. Enquanto isso, pedir ao usuário pra comentar numa foto e mandar uma DM nova de qualquer
   conta (não precisa mais ser testadora) — depois rodar o diagnóstico de novo pra confirmar
   que passou a aparecer dado real.
4. `content_publish` não tem um teste de só-leitura — só confirma publicando de fato (comando
   de publicação real já documentado/testado anteriormente nesta conversa).
5. Pendências de configuração do app que só o usuário pode editar (precisam de print pra eu
   orientar, não tenho acesso à tela): nome de exibição "Felizcred" (estava genérico "App"),
   ícone do app (ainda é o ícone padrão de balão de mensagem — falta logo real da Felizcred em
   formato quadrado 512-1024px), URL dos Termos de Serviço (`https://SEU_DOMINIO/termos`) e
   URL de exclusão de dados (`https://SEU_DOMINIO/privacidade`) — ambas estavam apontando por
   engano para facebook.com.

---

## IA conectada ao painel (conector MCP)

Aba **IA** no menu do painel: mostra a URL de um conector MCP (`POST /mcp/:token`, módulo
`mcp.js`) pra plugar no app oficial do Claude (claude.ai), inclusive **conta grátis** —
Configurações → Conectores → Adicionar conector personalizado → colar a URL. Decisão tomada
com o usuário 2026-09-29: **não é um chat embutido no painel** (isso exigiria a API paga do
Claude) — a conversa acontece no app de verdade do Claude, que por trás chama as ferramentas do
conector. Zero custo de API enquanto for esse desenho; só migraria pra chat embutido se um dia
quiser pagar por isso.

Implementado à mão (JSON-RPC 2.0 stateless), sem `@modelcontextprotocol/sdk`/Express/Zod, pra
não trazer dependência nova — o protocolo é simples o bastante sem o SDK. Autenticação: token
no próprio path da URL (`MCP_ACCESS_TOKEN` no Render), não header — claude.ai manda só a URL
por padrão num conector customizado (OAuth é opcional, não obrigatório).

Ferramentas hoje (`mcp.js`, lista completa em `TOOLS`): `painel_listar_canais`,
`whatsapp_listar_templates`, `whatsapp_agendar_campanha`, `whatsapp_listar_campanha_pendente`,
`agenda_publicar_post` (só texto/link, sem imagem ainda), `agenda_listar_posts`,
`ads_pesquisar_publico`, `ads_estimar_publico`, `ads_criar_campanha`,
`ads_criar_conjunto_anuncios`, `ads_criar_criativo_de_post_instagram`, `ads_criar_anuncio`,
`ads_listar_campanhas`, `ads_atualizar_status`, `analytics_resumo`, `fluxo_criar`,
`fluxo_no_criar`, `fluxo_definir_no_inicial`, `fluxo_opcao_adicionar`, `fluxo_ativar`,
`fluxo_desativar`, `fluxo_listar`, `fluxo_obter_grafo`, `fluxo_apagar`,
`email_listar_templates`, `email_criar_template`, `email_agendar_campanha`,
`email_listar_pendentes`, `email_enviar_avulso`, `retorno_criar`, `retorno_listar`,
`retorno_cancelar`. Toda ferramenta de criar campanha/conjunto/anúncio sai **sempre `PAUSED`**
— ativar (`ads_atualizar_status`) é a única que liga gasto de verdade, de propósito separada
das demais.

### Sugestão de pipeline por IA (Gemini grátis, 2026-10-04)

Diferente do conector MCP acima (chat livre no app do Claude), isto é uma chamada de API direta
e pontual: botão **"Sugestão da IA"** nos Detalhes do contato (painel-web, `chats.tsx`) que lê as
últimas 30 mensagens da conversa (`db.ultimasMensagens`) e pede pro Gemini sugerir a etapa do
pipeline + valores pros campos personalizados já cadastrados — nunca aplica sozinho, só devolve
a sugestão (`POST /painel/api/conversations/:businessId/:phone/sugestao-ia`, módulo `gemini.js`);
a pessoa clica "Aplicar" item por item.

Por que Gemini e não a API da Claude: decisão de custo, igual ao conector MCP acima — o nível
gratuito do Google AI Studio (sem cartão) cobre tranquilamente o volume de uma clínica pequena
(~1.000 atendimentos/mês ≈ 33 conversas/dia, bem abaixo da cota diária gratuita), e só é chamado
quando a pessoa clica no botão (não a cada mensagem nova, não em lote automático — fica caro e
desnecessário rodar sem alguém pedir).

Validação defensiva em `gemini.js`: `etapa_id` só é aceito se bater com um dos ids de etapa
realmente enviados na requisição (a lista de etapas válidas vem do frontend, via
`pipelineEstagiosPara` — o servidor não sabe qual funil cada canal usa); campos sugeridos só são
aceitos se o nome bater com um campo personalizado que já existe nesse negócio — a IA nunca cria
campo novo sozinha. Configurar: `GEMINI_API_KEY` no Render (ver tabela de variáveis acima).

**Nome do modelo muda com o tempo** — o Google aposenta modelo "flash" antigo pra usuário novo
sem muito aviso (`gemini-2.5-flash` parou de funcionar e virou `gemini-3.8-flash` entre a criação
desta feature em 04/10/2026 e o primeiro teste em produção, no mesmo dia). Se o botão voltar a
dar erro genérico depois de meses sem mexer em nada, o `console.error` do Render mostra a causa
real (`gemini.js` só expõe mensagem genérica pro painel) — provavelmente é só trocar
`GEMINI_MODEL` pro nome atual, que a própria mensagem de erro 404 da Google costuma recomendar.
`gemini.js` já tenta de novo 1x sozinho num 503 (sobrecarregado) antes de desistir — isso é
diferente de erro de nome de modelo (404), que não adianta tentar de novo.

### E-mail (Brevo) — templates, campanha em massa e retornos (2026-09-29)

`email.js` já existia (2 e-mails automáticos fixos via Brevo). Virou também uma peça de
marketing igual ao WhatsApp: `email_templates` (assunto+HTML, nosso banco — não depende de
criar template dentro do painel do Brevo), `emails_agendados` (fila de campanha em massa,
mesmo desenho do `broadcast_agendado`, processada por um `setInterval` próprio a cada 20s), e
`conversations.email` (persistido a partir de `capturarContatoEBoasVindas`, reusado depois).

**Retornos** (tabela `retornos`): lembrete agendado por conversa (ex.: "falar de novo em 6
meses", aniversário, lembrete de reunião) — `canal` define o que dispara: `whatsapp` (template
aprovado, mesma trava anti-reenvio do broadcast), `email` (via `email_templates`, exige e-mail
salvo na conversa) ou `ambos`. Processado por outro `setInterval` próprio (20s); sucesso em
pelo menos um canal já marca como enviado (mesmo critério de "sucesso parcial" da Agenda).

### Motor de fluxo dinâmico (2026-09-29) — criar fluxo novo por IA, sem código

Os fluxos fixos (Felipe, Ciahot, CLT etc.) **continuam exatamente como estavam** — escritos
em código, intocados, zero risco. O que existe agora é um motor **paralelo**, só pra número
que ainda **não tem** fluxo fixo escrito (ex.: um número novo de cliente): o fluxo vira dado
no banco (tabelas `fluxos_dinamicos`, `fluxo_nos`, `fluxo_opcoes`), e `getFluxo` (`server.js`)
monta um adaptador compatível com o resto do dispatcher só quando não acha fluxo fixo pra
aquele `business_id`.

Ferramentas MCP: `fluxo_criar`, `fluxo_no_criar` (tipo `mensagem`, `acao` [tag/pipeline] ou
`horarios` — ver Google Agenda abaixo), `fluxo_definir_no_inicial`, `fluxo_opcao_adicionar`
(botão, máx. 3 por mensagem), `fluxo_ativar`, `fluxo_desativar`, `fluxo_listar`,
`fluxo_obter_grafo`, `fluxo_apagar`.

**Gaps conhecidos do V1**: sem nó de "esperar X minutos" (só avança por clique de botão/item de
lista, sem lembrete de inatividade); sem captura de texto livre (só botão/lista); editar o texto
de um fluxo FIXO (Felipe/Ciahot/CLT) continua exigindo migrar aquele fluxo especificamente pra
esse motor — não foi feito pra nenhum dos fluxos existentes, só serve pra número novo.

#### Vários fluxos por número via gatilho de palavra-chave (2026-09-30)

`fluxo_ativar` continua existindo (define o fluxo "padrão" de um número, pro 1º contato), mas
agora um número pode ter **vários fluxos dinâmicos ao mesmo tempo**, cada um disparado por uma
palavra-chave própria (ex.: "botox" → fluxo Botox, "ortodontia" → fluxo Ortodontia), sem precisar
estar "ativo". Tabela `fluxo_gatilhos` (já existia, criada mas não usada até aqui — agora
funciona de verdade). `getFluxo` ficou sticky: o contato continua no fluxo específico que ele
entrou (via `fluxo_estado_contato`/nó salvo), não só no fluxo padrão do número — sem isso os
botões da 2ª mensagem em diante não bateriam. Ferramentas MCP: `fluxo_gatilho_criar`,
`fluxo_gatilho_listar`, `fluxo_gatilho_apagar`. 100% opt-in: número sem nenhuma linha em
`fluxo_gatilhos` se comporta exatamente como antes.

#### Retorno/campanha conectada a um fluxo + variáveis do template (30/09/2026)

Dois problemas reais que o usuário trouxe sobre `retornos`/campanha em massa:

1. **Variáveis do template** (ex. aniversário com nome + data): `enviarUmBroadcast` já
   preenchia `{{1}}` sozinho com o nome salvo da conversa (comportamento antigo, continua
   valendo se nada for informado). Agora aceita `whatsapp_params`/`whatsappParams` — 1 item por
   variável `{{1}}`,`{{2}}`... na ordem, cada item podendo usar os tokens `{{nome}}` e `{{data}}`
   (resolvidos na hora do envio, ver `resolverTokenParametro`).
2. **"Retorno solto" que precisa virar conversa de verdade** (ex. template só "Bom dia!" pra
   reabrir a janela de 24h, e a resposta do cliente deveria cair num fluxo, não no atendimento
   padrão — mesmo espírito do ManyChat ao conectar um broadcast a um Flow): `retornos.fluxo_id`
   e `broadcast_agendado.fluxo_id` (opcional). Ao enviar com sucesso, marca
   `fluxo_passo = "aguardando_fluxo_<id>"` na conversa; `getFluxo` resolve esse fluxo ANTES de
   qualquer outra coisa (vale pra número com fluxo fixo também, não só dinâmico). O disparo em
   si reaproveita o mecanismo já existente de "conversa inativa → manda o fluxo" — zero código
   novo de dispatch, só ensinar `getFluxo` a reconhecer a sentinela. Funciona porque um retorno
   só é enviado depois de 24h+ sem resposta (é o motivo de precisar de template), então a
   próxima mensagem do contato sempre bate esse gatilho de inatividade.

Exposto em: diálogo "Agendar retorno" (conversa) e "Envio em massa" (campanha) no painel — campo
"Parâmetros do template" e seletor "Conectar a um fluxo"; `GET /painel/api/fluxos/:businessId`
(novo, só leitura — criar/editar nó continua via MCP); ferramenta MCP `retorno_criar` ganhou
`whatsapp_params`/`fluxo_id`.

#### Agendamento de horário real via Google Agenda (2026-09-30)

Nó `horarios` no fluxo dinâmico: manda os próximos horários livres (consulta `freebusy` de
verdade, respeita o expediente configurado) como lista do WhatsApp; ao escolher, cria o evento
na Google Agenda (`google.js`) e confirma pro cliente. Configuração por número (`agenda_calendar_configurar`
— calendário, hora início/fim, duração do atendimento; padrão: `primary`, 9h-18h, 60min,
seg-sex). Ferramentas MCP: `agenda_calendar_configurar`, `agenda_calendar_horarios_disponiveis`,
`agenda_calendar_agendar`. Horário sempre calculado em horário de Brasília fixo (UTC-3, sem
horário de verão — mesma convenção de `timestampDeDataHora` em `agenda.js`), independente do
fuso do servidor.

**Pré-requisito ainda pendente**: `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` não estão
configurados no Render em produção (testado em 30/09/2026 — ferramenta retorna erro claro, não
quebra nada, mas nenhuma chamada de Calendar funciona até isso ser resolvido). Precisa: 1) criar
credencial OAuth no Google Cloud Console (mesmo projeto do Contacts, se já existir) com a
Calendar API ativada; 2) colocar `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` nas env vars do
Render; 3) abrir `/painel/api/google/autorizar` logado no painel (o `prompt=consent` força a
tela de novo mesmo quem já autorizou só o escopo de Contacts antes).

#### Tags e etapa de qualificação liberadas pra qualquer canal (2026-09-30)

Antes só apareciam pro número principal da Felizcred (`CANAL_ANALYTICS_LABEL`, funil de
empréstimo). Agora todo canal WhatsApp tem o seletor de tags/etapa na conversa — com uma lista
de etapas **genérica** (`novo` / `em_atendimento` / `cliente` / `perdido`) quando não é a
Felizcred, ver `pipelineEstagiosPara` em `painel-web/src/lib/api.ts`. Botão de gerenciar tags
agora também aparece direto na conversa (`GerenciarTags`, reaproveitado de `analytics.tsx`), não
só na aba Analytics.

#### Backup de conversa por e-mail (2026-09-30)

Botão "Backup por e-mail" na conversa (`POST /painel/api/conversations/:businessId/:phone/exportar-email`)
manda o histórico inteiro em HTML pro e-mail de backup configurado (1 por canal, `GET/POST
/painel/api/email-backup/:businessId`), via Brevo — complementa o botão "Exportar" já existente
(baixa `.txt` no navegador). Existe pra não depender só do WhatsApp guardar o histórico.

---

## Campanhas de Anúncios (API de Marketing)

Gerenciamento de campanhas pagas (Instagram/Facebook) via Marketing API, pedido direto no chat
— sem formulário no painel. Módulo `ads.js`, rotas em `server.js`, visualização/controle no
painel (botão 📊 — lista campanhas com gasto/impressões/cliques/CTR, pausa/ativa).

### App FELIZCRED publicado (18/07/2026) — bloqueio de `POST /adcreatives` removido

O app saiu do modo de desenvolvimento (tela **Publicar** no developers.facebook.com mostra
status "Publicado"). Testado nesse dia com token avulso (`ads_management`+`ads_read`): o erro
1885183 ("app não publicado") **não ocorre mais** — `POST /adcreatives` agora responde com
erros normais de validação de parâmetro (ex: ID de mídia do Instagram desatualizado), não mais
com bloqueio de plataforma. Ou seja, a partir de agora **dá pra criar o criativo direto via API**
(`criarCreativoDePublicacaoInstagram` em `ads.js`), sem precisar mais do passo manual "usuário
cria o primeiro anúncio no Gerenciador" descrito na receita abaixo — mas a receita continua
documentada como fallback caso algo volte a travar.

Detalhe descoberto no teste: o `source_instagram_media_id` salvo de campanhas antigas
(`3588869927198956744`, post DHOOi8jxpzI) não é mais aceito ("must be a valid Instagram media
V2 ID") — precisa buscar o ID atual antes de reusar. Instagram Business ID da conta conectada:
`17841405493321848` (obtido via `GET /act_{AD_ACCOUNT_ID}/instagram_accounts`). Buscar a lista
de mídia (`GET /{instagram_business_id}/media`) exige um token com `instagram_business_basic`,
que o token de Marketing API (só `ads_management`/`ads_read`) não tem.

### Configuração já feita

- Caso de uso "Criar e gerenciar anúncios com a API de Marketing" adicionado ao app
  (`ads_management`, `ads_read`) — **não precisou de Análise do App**, diferente do Instagram,
  porque é a própria conta de anúncios do usuário (não de terceiros).
- Conta de anúncios: `act_945463391448600` (pessoal, moeda BRL, cartão configurado).
- Instagram `@felizcred` conectado a essa conta de anúncios (Business Manager → Contas do
  Instagram → "Conectar ativos" → Contas de anúncios) — necessário para anunciar publicações
  existentes do Instagram.
- Token de acesso trocado por um de **longa duração** (60 dias, gerado em 26/06/2026 —
  **expira por volta de 25/08/2026**). Pra renovar quando vencer: gerar um token curto em
  **Casos de uso → Ferramentas → Obter token de acesso** (marcar `ads_management` e
  `ads_read`) e trocar por um longo:
  ```bash
  curl "https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id={APP_ID}&client_secret={APP_SECRET}&fb_exchange_token={TOKEN_CURTO}"
  ```
- Variáveis no Render: `META_ADS_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID` (`act_945463391448600`).

### Como pedir uma campanha nova

Não tem tela — basta pedir no chat (ex: "crie uma campanha de R$25/dia pra consignado CLT,
foco em gerentes de supermercado SC/RS"). Toda campanha é **criada pausada**; revisão e
ativação são manuais (painel → 📊, ou Gerenciador de Anúncios).

### Como pesquisar público (cargo, interesse, localização)

```bash
curl -G "https://graph.facebook.com/v21.0/act_{AD_ACCOUNT_ID}/targetingsearch" \
  --data-urlencode "q={termo}" \
  --data-urlencode "type=adworktitle" \   # ou adinterest, adgeolocation
  --data-urlencode "access_token={TOKEN}"
```
Tipos úteis: `adworktitle` (cargo autodeclarado), `adinterest` (interesses/comportamentos),
`adgeolocation` (estado/cidade — usar `location_types=["region"]` pra estado).

Antes de criar o conjunto de anúncios, testar o tamanho do público:
```bash
curl -G "https://graph.facebook.com/v21.0/act_{AD_ACCOUNT_ID}/delivery_estimate" \
  --data-urlencode "optimization_goal=CONVERSATIONS" \
  --data-urlencode "targeting_spec={JSON da segmentação}" \
  --data-urlencode "access_token={TOKEN}"
```

### O que aprendemos sobre público de nicho (gerente de supermercado/mercearia, SC+RS)

- O Meta **não tem** cargo "gerente de supermercado" nem targeting por rede/empregador
  (testamos Koch, Angeloni, Bistek — nada relevante). O mais próximo é o cargo genérico
  **"Gerente"** (id `137453372957907`, autodeclarado no perfil — não confundir com
  comportamento "Administrador de Página sobre Varejo", que é perfil de pequeno
  dono/comerciante, não de gerente contratado).
- Interesses do setor: **Supermercado** (`6003061708328`), **Mercearia** (`6003174128015`),
  **Frios** (`6003142965761`).
- **E** (Gerente E interesse no setor, SC+RS) = público minúsculo, **~3 mil pessoas** — risco
  real de não entregar.
- **OU** (Gerente OU interesse no setor) = público gigante, **~3,2 a 3,7 milhões** —
  praticamente igual a usar só os interesses soltos (provável causa da instabilidade nas
  campanhas antigas: CSV mostrava custo por resultado de R$0,27 a R$56,79, com vários
  "not_delivering").
- Interesses de liderança/gestão/MBA genéricos são enormes (200-560 milhões, não ajudam a
  filtrar) e como área de formação acadêmica são minúsculos no mundo todo (7-11 mil, não dão
  volume). Nenhuma combinação resolve o meio-termo — é limitação real da plataforma pra esse
  nicho, não falta de tentativa.
- **Decisão tomada**: seguir com uma série de testes A/B aceitando alguma imprecisão de
  público — a qualificação real do lead acontece **manualmente na conversa do WhatsApp**
  (perguntar/confirmar se quem respondeu é de fato gerente de supermercado/mercearia ali, não
  tentar resolver isso na segmentação do anúncio). Variantes definidas:
  - **A**: público restrito (Gerente E Supermercado/Mercearia/Frios, SC+RS, ~3 mil) como
    semente, com Expansão de Segmentação Detalhada do Meta ligada (deixa o algoritmo achar
    parecidos além da definição literal).
  - **B**: só localização (SC+RS) + idade 24-58, sem interesse/cargo nenhum — 100%
    Advantage+, deixando o Meta otimizar livre pra "Conversas por mensagem".
- Criativo: usar a publicação já existente do Instagram via `source_instagram_media_id`
  (ex: `3588869927198956744`) em vez de subir imagem nova — exige o Instagram conectado à
  conta de anúncios (já feito, ver acima).
- A funcionalidade de **Audiência Salva** (`/saved_audiences`) está bloqueada pro app
  ("Application does not have the capability") — não impede nada, só não dá pra salvar a
  segmentação como objeto reutilizável; ela vai direto no conjunto de anúncios na hora de criar.

### Teste A/B definido em 06/07/2026 (substitui o desenho anterior de 2 variantes)

6 campanhas, todas com **R$5,80/dia**, criadas **ativas**, rodando até **sexta 10/07/2026
23:59** (horário de Brasília), objetivo Conversas por mensagem (WhatsApp), criativo da
publicação existente do Instagram (`source_instagram_media_id: 3588869927198956744`,
mesma do link instagram.com/p/DHOOi8jxpzI):

| Campanha | Público |
|---|---|
| RS - Gerente - Homem | RS, homens 25+, cargo "Gerente" (`137453372957907`), sem interesses |
| RS - Gerente - Mulher | RS, mulheres 25+, idem |
| SC - Variante A - Homem | SC, homens 25+, Gerente **E** Supermercado/Mercearia/Frios, expansão ligada |
| SC - Variante A - Mulher | SC, mulheres 25+, idem |
| SC - Variante B - Homem | SC, homens 25+, sem cargo/interesse (Advantage+) |
| SC - Variante B - Mulher | SC, mulheres 25+, idem |

**Quinta-feira 09/07/2026 às 9h**: pausar a campanha de pior resultado (painel 📊 ou pedir no
chat). Sexta: comparar todas e decidir a vencedora.

### Status (06/07/2026 à noite): teste A/B COMPLETO e NO AR

As 6 campanhas estão completas (campanha + conjunto + anúncio), ativas, com o primeiro
anúncio já aprovado e os demais em revisão da Meta. O anúncio usa a publicação do Instagram
DHOOi8jxpzI com botão de WhatsApp (criativo `1028074113254702`, criado pelo usuário no
Gerenciador de Anúncios e **reaproveitado via API nos outros 5 conjuntos** — descoberta
importante: o bloqueio de app em desenvolvimento vale só pra `POST /adcreatives`; criar
`POST /ads` referenciando `creative_id` existente funciona normal).

### Detalhe da criação original (mantido para referência)

As 6 campanhas + conjuntos foram criados via API em 06/07/2026, **ativos**, orçamento
R$5,80/dia cada, término automático 10/07/2026 23:59. **Sem anúncio dentro** (não roda nem
gasta até ter anúncio). IDs:

| Campanha | ID campanha | ID conjunto |
|---|---|---|
| Felizcred RS - Gerente - Homem | 120248549614840006 | 120248549615270006 |
| Felizcred RS - Gerente - Mulher | 120248549615530006 | 120248549616760006 |
| Felizcred SC - A GerenteSetor - Homem | 120248549619110006 | 120248549620440006 |
| Felizcred SC - A GerenteSetor - Mulher | 120248549620730006 | 120248549620850006 |
| Felizcred SC - B Aberto - Homem | 120248549621090006 | 120248549621290006 |
| Felizcred SC - B Aberto - Mulher | 120248549621820006 | 120248549622090006 |

**Os anúncios em si o usuário cria no Gerenciador de Anúncios** (1 por conjunto, usando a
publicação existente do Instagram DHOOi8jxpzI + botão WhatsApp, e duplicando para os demais
conjuntos), porque a criação de criativos via API está bloqueada: **o app FELIZCRED está em
modo de desenvolvimento e a Meta bloqueia `POST /adcreatives` de apps não publicados**
(erro 1885183), inclusive com imagem própria. Publicar o app travou em "requisitos
incompletos" (o campo "Exclusão de dados do usuário" do Básico reverte sozinho para
facebook.com ao salvar — bug/validação da Meta não resolvido).

### RECEITA para criar anúncios em lote (processo combinado com o usuário)

Enquanto o app FELIZCRED estiver em modo de desenvolvimento, `POST /adcreatives` é bloqueado
(erro 1885183), mas `POST /ads` reaproveitando um `creative_id` existente **funciona**.
O processo combinado é:

1. Claude cria via API as campanhas + conjuntos (segmentação, orçamento, datas, destino
   WhatsApp) — isso nunca é bloqueado.
2. O **usuário cria só o PRIMEIRO anúncio** no Gerenciador de Anúncios, dentro de um dos
   conjuntos ("Usar posts existentes" → post do Instagram → botão WhatsApp). Sem aceitar
   nenhuma recomendação Advantage+ (elas desmontam a segmentação do teste).
3. Claude roda `listarAnuncios()` (`ads.js`) pra pegar o `creative{id}` do anúncio criado e
   replica nos demais conjuntos com `criarAnuncio({ conjuntoId, creativoId, status })` —
   1 chamada por conjunto, sem UI. Foi assim que os 5 anúncios restantes do teste de
   06/07/2026 foram criados (criativo `1028074113254702`).
4. Duplicar pelo Gerenciador **não** funciona bem entre campanhas diferentes (a cópia perde
   Página/Instagram/post e trava a edição) — não perder tempo com isso de novo.

### Aprendizados da API de Marketing (custou horas — não redescobrir)

- `POST /campaigns` agora **exige `is_adset_budget_sharing_enabled: true|false`** quando não
  usa orçamento de campanha (usamos `false` p/ teste A/B limpo).
- `POST /adsets` exige `bid_strategy` explícita (usamos `LOWEST_COST_WITHOUT_CAP`) e, p/ novos
  adsets, `targeting.targeting_automation.advantage_audience` (0 = mantém gênero/idade rígidos).
- `targeting_optimization` foi **removido** — a Expansão de Segmentação Detalhada agora é
  automática (a variante A ganha expansão sem configurar nada).
- Anúncio de WhatsApp (`destination_type: WHATSAPP`) exige `promoted_object: { page_id }` de
  Página com **WhatsApp Business** conectado (conta pessoal vinculada → erro 2446885).
  Criamos a Página **"Feliz cred correspondente bancario" (1119238764613554)** com o número
  +55 47 99686-4687 conectado como principal, e o @felizcred vinculado a ela.
- Chaves de região (`/search?type=adgeolocation&location_types=["region"]`): RS = 456, SC = 459.
- `source_instagram_media_id` exige o **ID Graph/V2** da mídia (ex: 18385327756113225 para o
  post DHOOi8jxpzI), não o ID decodificado do link. Dá pra obter via rota
  `/painel/api/instagram/publicacoes` (tem `media_url` também).
- Imagem já subida na conta de anúncios: hash `031e9c81e64cd593b5fdc74f3d02029a` (imagem do
  post DHOOi8jxpzI, "IMPORTANTE! Gerente ou supervisor").
- O rascunho antigo "Felizcred - Teste A/B Gerentes Varejo SC-RS [RASCUNHO]" (26/06, pausado,
  sem anúncios) continua lá — pode ser apagado quando o usuário quiser.
- **Bug crítico encontrado em 31/07/2026 no `graphRequest` de `ads.js`**: requests POST sem
  header `Content-Length` explícito saem com `Transfer-Encoding: chunked` (comportamento
  padrão do `https` do Node quando não se define o tamanho do corpo) e a Graph API às vezes
  **perde/derruba um parâmetro do meio do corpo** nesse modo — ex: `special_ad_categories`
  chegava como "obrigatório e ausente" mesmo sendo enviado corretamente (confirmado
  comparando byte a byte com um `curl --data-urlencode` idêntico, que funcionava). Corrigido
  adicionando `"Content-Length": Buffer.byteLength(body)` no header de toda request com
  corpo. Se voltar a aparecer erro "parâmetro obrigatório" com um parâmetro que claramente
  foi enviado, é isso — não é bug de payload.

### Campanhas "Cota Certa Seguros" criadas em 31/07/2026 (site/produto novo, primeira leva)

Pedido do usuário: instalar o Pixel do Meta no site `cotacertaseguros.com.br` e criar 4
campanhas de tráfego pro site (`/cotar/`), R$30/dia no total dividido entre elas
(R$7,50/dia cada), copy no estilo "descubra agora quanto fica o seguro do seu carro, em
apenas 2 minutos". Todas **criadas pausadas** (padrão do projeto — ativação é manual).

- **Pixel**: criado no ato, `Cota Certa Seguros`, ID `1060589406422111`. Instalado no
  `<head>` das 13 páginas de `cotacerta-seguros/` (home, `/cotar/`, blog) — dispara
  `PageView` em toda página e `Lead` customizado nos dois pontos de conversão do funil
  (fim da cotação completa e popup "quero que me liguem"). **Sem `pages_read_engagement`
  suficiente pra confirmar disparo real via teste automatizado** (headless browser é
  bloqueado pelo próprio anti-fraude do `fbevents.js`) — confirmar disparo de verdade no
  Gerenciador de Eventos → Testar Eventos, com navegador normal, antes de confiar 100% nos
  dados de conversão.
- **Criativos**: sem banco de fotos/design pronto pro produto de seguro, então os 4
  criativos foram gerados localmente (HTML+screenshot, 1080×1350) reaproveitando os assets
  reais do site — logo, as 4 logos de seguradora parceira (`img/porto.webp` etc.) e a foto
  `img/hero-auto.jpg`. **São um placeholder funcional, não a versão final** — o ideal é
  trocar por fotos reais (motorista de app de verdade pro criativo de nicho, por exemplo)
  antes de escalar o orçamento.
- **Página do anúncio**: usada a única Página confirmada utilizável com este token,
  `1119238764613554` ("Feliz cred correspondente bancario") — **problema conhecido**: o
  anúncio aparece com esse nome de página (marca errada pra um anúncio de seguro). Criar uma
  Página própria "Cota Certa Seguros" no Business Manager e trocar o `page_id` nos 4
  criativos antes de ativar é o ideal (ativar como está funciona, mas confunde quem vê).
- Objetivo `OUTCOME_TRAFFIC`, `optimization_goal: LINK_CLICKS`, `destination_type: WEBSITE`,
  link `https://www.cotacertaseguros.com.br/cotar/`, `bid_strategy:
  LOWEST_COST_WITHOUT_CAP`, público SC+RS (mesmas regiões 459/456 do teste de consignado).

| Campanha | Público | ID campanha | ID conjunto | ID anúncio |
|---|---|---|---|---|
| Cota Certa - Comparacao 7 Seguradoras | SC+RS, 25-55, interesse "Seguro de veículo" (`6003633149383`) | 120249252547780006 | 120249252547910006 | 120249252548190006 |
| Cota Certa - Descubra o Preco (2 min) | SC+RS, 25-55, aberto (sem interesse) | 120249252548300006 | 120249252548400006 | 120249252548570006 |
| Cota Certa - Corretor de Verdade | SC+RS, 25-55, interesse "Seguro de veículo" | 120249252548660006 | 120249252548710006 | 120249252548940006 |
| Cota Certa - Nicho Motorista de App | SC+RS, 21-50, interesse "Uber (empresa)" (`6004675264764`) | 120249252549080006 | 120249252549200006 | 120249252549440006 |

**Antes de ativar**: revisar os 4 anúncios no Gerenciador (imagem/texto/página), e
idealmente resolver o `page_id` genérico acima primeiro.

### Atualização 31/07/2026 (mesmo dia) — troca de Página tentada, criativos redesenhados

Pedido do usuário: usar a Página "Solutions Engineering Team" (`105193575892026`) em vez da
"Feliz cred correspondente bancario", e trocar o visual de fundo dos criativos por uma foto
de carro batido que o usuário colou no chat.

- **Foto colada no chat: sem acesso a ela por arquivo — resolvido.** Confirmado (busca
  exaustiva em `AppData/Local/Temp`, `Downloads`, `Pictures`, caches do próprio Claude Code)
  que imagens coladas direto na conversa não ficam disponíveis como arquivo; só existem como
  conteúdo de visão dentro da mensagem. Não é bloqueio de permissão, é limitação real do
  canal. O usuário salvou a imagem (gerada por ele no ChatGPT) em
  `felizcred-site/logo/ChatGPT Image 31 de jul. de 2026, 18_33_01.png` e apontou o caminho —
  copiada pra `cotacerta-seguros/img/acidente-carro.png` e usada como fundo real dos 3
  criativos com foto (substituindo o grafismo de vidro trincado). Hashes atualizados:
  `0ae08920dae518f29aa356639baf42d7` (preço), `8b10380be88faba11b2d7ffe2b65b738` (corretor),
  `77a7c34ec8398d024368d03a4d587161` (nicho app). Preview real conferido de novo, ok.
- **"Solutions Engineering Team" não funcionava pra criar anúncio — resolvido pelo usuário.**
  `POST /adcreatives` retornava `error_subcode 1815202` — "a Página não tem acesso à conta do
  Instagram". Tentei contornar restringindo o conjunto de anúncios só pro posicionamento
  Facebook (`publisher_platforms: ["facebook"]`), mas o erro acontecia na validação do
  criativo em si, antes de posicionamento entrar em jogo — não adiantou, e o token não tem
  `pages_read_engagement` pra sequer inspecionar a Página. O usuário resolveu manualmente no
  Business Manager: criou/vinculou a conta do Instagram **@cotacertaseguros**
  (`17841437674153172`) a essa Página. Testei de novo com `POST /adcreatives` simples (sem
  `instagram_actor_id` — passar esse campo explicitamente dá erro "must be a valid Instagram
  account id", token não tem escopo pra isso, mas **não precisa**: só ter a Página com IG
  vinculado já resolve o erro original) e funcionou. Os 4 anúncios foram atualizados pra usar
  `page_id: 105193575892026` (Solutions Engineering Team). Preview real conferido, ok.
- **Pendência final**: o anúncio agora mostra o nome "Solutions Engineering Team" como
  anunciante (é o nome de exibição da própria Página, não muda s vinculando Instagram).
  Tentei renomear via `POST /{page_id}` com `name` — bloqueado: `"Application does not have
  the capability to make this API call"` (falta permissão de app tipo `pages_manage_metadata`,
  igual ao histórico de Instagram desta mesma seção do README). **Sem contorno por API** —
  o usuário precisa renomear a Página manualmente (Business Manager → Configurações →
  Páginas → Solutions Engineering Team → editar nome pra "Cota Certa Seguros"); depois disso
  atualiza sozinho em todos os 4 anúncios, sem precisar mexer em mais nada.
- **O que foi feito em vez disso**: os 3 criativos com foto (Descubra o Preço, Corretor de
  Verdade, Nicho Motorista de App) foram redesenhados com um grafismo de "vidro
  trincado"/impacto (SVG, sem foto real) sobre fundo vermelho-escuro + selo "⚠️ ATENÇÃO",
  reforçando o gancho de aversão à perda, e reenviados como novos criativos (mesma
  campanha/conjunto/anúncio, `creative_id` trocado via `POST /{ad_id}`). O de "Comparação 7
  Seguradoras" manteve a imagem original (grid de logos, não usa foto). Novos hashes de
  imagem: `c795e6b51cbbc6ba7cb5729ceb9877e5` (preço), `780e8e57db81a0e159d2747f9dab03f3`
  (corretor), `3d9e00e8c793bfe3c06a9e3a523e5faa` (nicho app). Preview real conferido, tudo
  renderizando certo.

### Ativadas em 31/07/2026 (mesmo dia) — as 4 campanhas estão no ar

Usuário decidiu manter o nome "Solutions Engineering Team" como está (não é prioridade
resolver agora) e pediu pra ativar. Confirmado o público com o usuário antes de ativar
(puxado direto da API, não da memória da conversa) e as 4 campanhas + conjuntos + anúncios
foram ativados via `POST /{id}` com `status: ACTIVE` nos três níveis. Confirmado depois via
`GET .../campaigns?fields=status,effective_status` que as 4 estão `ACTIVE`/`ACTIVE`:

| Campanha | Público | Orçamento |
|---|---|---|
| Comparação 7 Seguradoras | SC+RS, 25-55, interesse "Seguro de veículo" | R$7,50/dia |
| Descubra o Preço (2 min) | SC+RS, 25-55, aberto (sem interesse) | R$7,50/dia |
| Corretor de Verdade | SC+RS, 25-55, interesse "Seguro de veículo" | R$7,50/dia |
| Nicho Motorista de App | SC+RS, 21-50, interesse "Uber (empresa)" | R$7,50/dia |

Total R$30/dia. Próximo passo natural (não pedido ainda): acompanhar gasto/resultado pelos
próximos dias (painel → 📊, ou pedir no chat) e decidir se pausa a de pior desempenho, mesmo
padrão usado no teste A/B do consignado abaixo.

### RESULTADO FINAL do teste (06→10/07/2026, apurado 11/07)

Gasto total R$147,60 · 19 conversas iniciadas · média R$7,77/conversa:

| Campanha | Conversas | Custo/conversa | CTR |
|---|---|---|---|
| 🏆 SC - B Aberto - Homem | 8 | R$3,04 | 1,77% |
| RS - Gerente - Homem | 4 | R$6,17 | 0,86% |
| RS - Gerente - Mulher | 3 | R$8,19 | 0,77% |
| SC - A Gerente+Setor - Mulher | 2 | R$12,33 | 0,93% |
| SC - A Gerente+Setor - Homem | 1 | R$24,67 | 0,93% |
| SC - B Aberto - Mulher | 1 | R$24,66 | 0,99% |

**Rodada 2 (11→16/07/2026)**: reativadas em 11/07 as duas vencedoras — **SC - B Aberto -
Homem** e **RS - Gerente - Homem** — com R$7,70/dia cada (R$85 total dividido entre as
duas até quinta 16/07 23:59, pedido do usuário). Mesmos anúncios já aprovados (sem nova
revisão). O fluxo do WhatsApp reformulado em 11/07 recebe esses leads. Ainda em 11/07,
somaram-se:
- **RS - Gerente - Mulher** reativada: R$5,70/dia até terça 14/07 23:59 (R$20 total).
- **RS - Gerente Varejo - Homem** (NOVA, campanha `120248732836350006`): filtro diferente
  pra chegar em gerente de varejo — (cargos Supervisor `104372906264935` OU GERENTE
  COMERCIAL/DEP.VENDAS `257037871086800` OU Gerente Regional de Vendas `138347752858893`
  OU comportamento Administradores de lojas `6377178995383`) **E** interesses (Varejo
  `6003778400853` OU Supermercado OU Mercearia), RS, homens 25+, público-semente estimado
  4,6-5,4 mil. Orçamento mínimo da Meta (**piso descoberto: R$5,23/dia**) → R$5,30/dia,
  até quarta 15/07 23:59. Justificativa do usuário: no RS "é melhor fazer processo".
- Total no ar na rodada 2: 4 campanhas (~R$26,40/dia somadas, términos automáticos ter/qua/qui).

**RESULTADO da rodada 2 (11→16/07/2026, apurado 16/07)** — R$119,38 gastos, 14 conversas
(R$8,53/conversa; rodada 1 foi R$7,77):

| Campanha | Gasto | Conversas | Custo/conversa | Obs |
|---|---|---|---|---|
| SC - B Aberto - Homem | R$38,56 | 8 | R$4,82 | caiu de R$3,04; zerou nos 2 últimos dias |
| RS - Gerente - Homem | R$38,33 | 3 | R$12,78 | dobrou o custo (era R$6,17); frequência ~2 |
| RS - Gerente - Mulher | R$19,23 | 0 | — | zero; cortar de vez |
| RS - Gerente Varejo - Homem (novo) | R$23,26 | 3 | R$7,75 | CTR 0,75%; filtro não superou o aberto |

**Porém, no funil do WhatsApp o custo por lead QUALIFICADO melhorou**: 22 conversas novas
no painel, 15 clicaram TRABALHO/TRABALHEI (68%), 4 completaram até nome/cidade e 2
escolheram produto na lista nova (SAQUE FGTS e CARRO EM GARANTIA) = 6 leads aproveitáveis
→ **R$19,90/lead** vs R$24,60 na rodada 1. O fluxo reformulado + lembretes seguraram mais
gente até o fim.

**Diagnóstico da queda nas conversas**: fadiga de criativo/público — a mesma imagem (post
de março) rodou 10 dias seguidos nos mesmos públicos pequenos; frequência chegou a ~2 no
RS, CPM subiu (R$17-20) e a campeã zerou conversas em 15-16/07. **Próxima alavanca é
trocar o criativo** (nova imagem/vídeo, 2-3 variações no público vencedor SC aberto
homem), não testar mais públicos. Lookalike ainda não é viável (~50 contatos; precisa ~100).

**Conclusões** (rodada 1): (1) público aberto (Advantage) venceu a segmentação detalhada por 3x —
qualificar no fluxo do WhatsApp, não no targeting, foi a decisão certa; (2) homens
respondem muito mais a esse criativo (13 x 6 conversas); (3) a vencedora também teve
conversas mais profundas (6 first_reply e 3 leads registrados pela Meta); (4) RS só-cargo
ficou no meio-termo. **Próxima rodada sugerida** (não criada ainda): público aberto,
homens 25+, SC e RS (o aberto não chegou a ser testado no RS). Antes de escalar, conferir
no painel a **qualidade** das 19 conversas (quantas clicaram TRABALHO/TRABALHEI na triagem).
- Mais adiante (não decidido ainda): testar Público Semelhante (Lookalike) a partir dos
  contatos reais que já converteram no WhatsApp/Instagram — tende a performar melhor que
  qualquer combinação manual de cargo/interesse, mas precisa de volume mínimo de contatos
  (~100+) e ainda não foi avaliado se já temos isso no banco.

---

## Estado atual do projeto (resumo)

- Backend Node puro (`server.js`) + `db.js` (Turso) + `whatsapp.js` (chamadas à Graph API)
- Deploy no **Render** (free tier), repositório em `github.com/salvadorfelipee-creator/meuwhats`
- Histórico de conversas no **Turso** (permanente); mídias (fotos/áudios/vídeos) só no disco
  do Render (não permanente — ver aviso acima)
- Dois números WhatsApp Business conectados, com abas no painel
- Envio em massa via template implementado (botão 📢 no painel) — template `aviso_taxa_clt`
  aprovado e testado
- Resposta automática aos botões do template (`Quero saber mais` / `Não quero receber mais`)
- Automações do Instagram implementadas no código (comentário→DM, story reply→DM, primeira
  DM→boas-vindas), publicação e leitura de insights via API — Análise do App **aprovada**
  (confirmado via diagnóstico em 18/07/2026, ver seção "Status da Análise do App"). Rota
  `/painel/api/instagram/diagnostico` criada pra checar acesso real sem precisar de prints do
  App Dashboard. Mensagem trocada por um **menu de 5 opções** que gera link `wa.me` pro
  WhatsApp conforme a escolha (ver seção "Automações do Instagram") — implementado em
  18/07/2026, **ainda não testado em produção** (falta deploy + teste real).
- Páginas públicas de Política de Privacidade (`/privacidade`) e Termos de Uso (`/termos`)
  publicadas, usadas na Análise do App
- Gerenciamento de campanhas de anúncios via API de Marketing implementado (`ads.js` + rotas +
  botão 📊 no painel) — conta de anúncios e Instagram conectados e testados; pesquisa de
  público (cargo/interesse/localização) feita e documentada na seção "Campanhas de Anúncios"
  acima; falta decidir orçamento e criar de fato a campanha A/B (pausada)
- Atendimento automático com botões no WhatsApp implementado em 06/07/2026 (menu inicial para
  conversa nova/inativa 24h + fluxo do anúncio de gerente — ver seção própria acima). Pendente:
  o usuário vai definir o fluxo do botão CONSIGNADO CLT (hoje é resposta provisória).

---

## Rodar localmente

```bash
npm install
npm run build   # builda o painel novo (painel-web/, React) — gera painel-web/dist
VERIFY_TOKEN=meu_token_secreto ACCESS_TOKEN=xxx PHONE_NUMBER_ID=xxx PAINEL_USER=eu PAINEL_PASS=minhasenha node server.js
```

Acesse `http://localhost:3000/painel`. Diferente de antes, essa tela **não** pede o prompt
nativo do navegador — abre uma tela de login própria (mesmo usuário/senha de sempre,
`PAINEL_USER`/`PAINEL_PASS`), porque a autenticação agora acontece por chamada de API, não
mais na página HTML em si.

### Painel novo (`painel-web/`) — React + Tailwind + shadcn/ui

A partir de 2026-08-14, o painel deixou de ser HTML/CSS/JS puro (decisão de reformular o
visual pra um layout tipo WhatsApp Web, inspirado num template do 21st.dev) e passou a ser
uma SPA em `painel-web/` (Vite + React + TypeScript + Tailwind v4 + shadcn/ui), buildada e
servida como estático pelo próprio `server.js` (rotas `GET /painel`, `GET /painel/assets/*`
— ver `server.js`). O backend (`server.js`, `db.js`, `whatsapp.js` etc.) **não mudou**: é o
mesmo de sempre, só o front-end do `/painel` foi reescrito.

- **Onde mexer**: `painel-web/src/pages/chats.tsx` é a tela principal (conversas). Layout
  (barra lateral de ícones + seletor de canal WhatsApp/Instagram) fica em
  `painel-web/src/components/app-sidebar.tsx`. Cliente de API (Basic Auth) em
  `painel-web/src/lib/api.ts`.
- **Rodar em modo desenvolvimento** (hot reload, aponta pro backend local na porta 3000):
  ```bash
  cd painel-web
  npm install
  npm run dev
  ```
  Abre em `http://localhost:5173/painel/` (o `base: "/painel/"` do `vite.config.ts` é de
  propósito, pra bater com o path real em produção).
- **Deploy no Render**: o *Build Command* precisa incluir o build do painel novo. Configurar
  em Render → Environment → Build Command: `npm install && npm run build` (o `npm run build`
  da raiz já builda o `painel-web` — ver `package.json`). Sem isso, o deploy sobe o backend
  mas `painel-web/dist/` não existe e `/painel` quebra.
- **`GET /painel-antigo`**: o painel HTML antigo (`public/painel.html`) continua no ar como
  plano B, com o mesmo Basic Auth de sempre, enquanto o painel novo é validado em produção.
  Remover essa rota (e o arquivo) quando não precisar mais dele.
- **As 5 abas já estão portadas**: Conversas, Agenda (calendário + fila + histórico),
  Publicar (publicação direta multi-rede), Reels em massa (upload, fila com estimativa,
  piloto automático, espaço usado no R2) e Funil (ver abaixo) — todas ligadas às mesmas
  rotas que já existiam, backend sem mudança nenhuma (exceto o Funil, que é rota nova).

### Envio em massa (campanha por template) — reformulado em 17/08/2026

Botão **"Campanha"** no topo da lista de conversas (antes era só um ícone de rádio, sem
rótulo). Duas mudanças de fundo, motivadas por um caso real de "enviei mas não chegou em
nenhum dos dois números de teste, mesmo o painel mostrando sucesso":

- **Conta de envio escolhida dentro do diálogo**, não mais herdada do canal aberto no
  momento na lista de conversas — evita mandar campanha pelo número errado só porque
  era o que estava selecionado.
- **Nome do template não é mais digitado à mão** — vem de uma lista puxada direto da Meta
  (`GET /painel/api/templates/:businessId`, só os com `status: "APPROVED"`), então não tem
  mais como digitar um nome inexistente/não aprovado sem perceber. O idioma some do
  formulário — é lido automaticamente do template escolhido.
- Falhas agora aparecem **uma por uma** com o motivo (`resultados[].error`, texto cru que a
  Meta devolveu) embaixo do resumo, em vez de só "X falharam" sem dizer por quê.

Como descobre a WABA de cada número: `resolverWabaDoNumero` (server.js) mantém um cache de
10min do mapa `phone_number_id → waba_id`, construído chamando
`GET /{META_BUSINESS_ID}/owned_whatsapp_business_accounts` (WABAs que a Felizcred é dona) +
`.../client_whatsapp_business_accounts` (WABAs que outro portfólio compartilhou — caso do
Ciahot) e, pra cada uma, `GET /{waba_id}/phone_numbers`. `META_BUSINESS_ID` é o Business
Manager `599219759208171`, hardcoded em `server.js` igual aos outros IDs fixos do arquivo —
atualizar lá se algum dia migrar de Business Manager.

⚠️ Causa real do "aceito mas não entregue" desse caso: a WABA usada no teste estava sem
**forma de pagamento válida** cadastrada na Meta (Cobrança e pagamentos → Formas de
pagamento) — sem isso, conversa iniciada pela empresa (qualquer template fora da janela de
24h) é aceita pela API (retorna sucesso, gera `wamid`) mas a Meta **não entrega de fato**,
sem erro nenhum aparecer. Cadastrar forma de pagamento (pode reaproveitar um cartão já
cadastrado no portfólio) resolve.

**Intervalo entre mensagens + fila cancelável** (18/08/2026): o diálogo tem um campo
"Intervalo entre mensagens" (min/seg, 0 = manda tudo de uma vez). Com intervalo > 0, só o
1º contato sai na hora — os demais caem na tabela `broadcast_agendado` (banco, não memória do
processo) com seu próprio `agendado_para`, processados por um `setInterval` de 20s em
`server.js` (`broadcastProximoDevido`/`broadcastMarcarEnviado`/`broadcastMarcarErro`) — assim
sobrevive a fechar o painel ou a um redeploy no meio do envio, diferente de um `setTimeout`
solto. O diálogo mostra essa fila pendente (`GET /painel/api/broadcast-fila/:businessId`) com
botão **Cancelar** por item (`DELETE /painel/api/broadcast-fila/item/:id`) — só cancela quem
ainda está `pending`; se o agendador já pegou pra enviar (`processing`) ou já enviou (`sent`),
não reverte.

**Horário exato por contato** (21/09/2026): `POST /painel/api/broadcast-agendar/:businessId`
(sem botão, chamada direta autenticada) enfileira na mesma tabela/agendador, mas cada item
leva seu `agendadoPara` (ms epoch) — usado pra campanha com janela diária. Sempre mandar o
telefone **com `55` na frente** (`55`+DDD+9+8 dígitos): é o formato em que a resposta do
cliente chega no webhook, senão a conversa duplica. A trava de 30 dias contra reenvio de
template ao mesmo contato continua valendo (item vira `error`, não é reenviado).

### Normalização do "9º dígito" (celular brasileiro) — 18/08/2026

Bug reportado: o mesmo contato aparecendo **duas vezes** na lista de conversas (uma com o
nome salvo, outra só com o número), cada uma com seu próprio histórico. Causa: celular
brasileiro tem o 9º dígito (`55` + DDD + `9` + 8 dígitos = 13 no total), mas número digitado
à mão (lista de campanha colada de outro lugar) às vezes vem sem ele (`55` + DDD + 8 = 12) —
os dois formatos viravam chaves diferentes em `conversations`/`messages`
(`PRIMARY KEY (phone, business_number_id)`), gerando duas linhas pro mesmo contato real.

Corrigido em duas partes:
- `normalizarTelefoneBR` (`server.js`) — insere o 9 quando falta, chamada em todo ponto que
  grava telefone: entrada do webhook (`de = normalizarTelefoneBR(msg.from)`),
  `enviarUmBroadcast`, item agendado da fila de broadcast, e a rota manual de resposta
  (`/reply`, cobre o botão "Novo" de iniciar conversa digitando o número).
- Migração automática em `db.js` (dentro do `ready`, roda toda inicialização, idempotente) —
  varre `conversations` procurando pares "com/sem o 9" pro mesmo `business_number_id`, move as
  mensagens da linha sem o 9 pra linha canônica (com o 9), funde nome/última-mensagem, e apaga
  a duplicata. Só mexe se achar de fato um par — não força o 9 em número que nunca teve par.

### Reabrir fluxo automático pelo painel — 19/08/2026

Botão **"Reabrir fluxo automático"** no painel de detalhes do contato (ícone ⓘ da conversa,
não aparece pro Instagram). Antes, a ÚNICA forma de reabrir um fluxo travado era pedir pro
CLIENTE digitar "menu" — sem jeito do atendente forçar isso do lado de cá.
`POST /painel/api/conversations/:businessId/:phone/reabrir-fluxo` chama exatamente o mesmo
`dispararInicioFluxo` que a palavra-chave "menu" aciona.

### Bug: fluxo automático não disparava pra quem respondia rápido a uma campanha (19/08/2026)

Causa raiz de vários casos de "cliente respondeu e a automação nunca chegou" — confirmado
lendo os logs do Render (nenhum erro, nenhuma tentativa de envio registrada, o código nem
chegava a tentar). `processarEntry` decidia se a conversa estava "inativa" (e portanto se
devia disparar o menu/fluxo automático) comparando com `conversations.last_message_at` — mas
essa coluna é atualizada tanto por mensagem RECEBIDA quanto ENVIADA. Mandar o template de
campanha (`enviarUmBroadcast` → `db.upsertConversation`) já atualizava `last_message_at` na
hora do envio; quando o cliente respondia poucos segundos depois, a conversa parecia "já
ativa" (por causa do PRÓPRIO envio nosso, não da resposta dele) e o gatilho nunca abria.

Corrigido trocando a checagem pra `db.getUltimaMensagemRecebida` — só olha mensagens com
`direction = 'in'`, ignorando os envios da própria automação/campanha.
`conversations.last_message_at` continua sendo usado pra tudo mais (ordenação da caixa de
entrada, janela de 24h etc.), só a decisão de "disparar fluxo automático" mudou de fonte.

### Funil de qualificação (aba "Funil") e lembrete em 2 toques

Adicionado em 2026-08-15. Duas peças:

1. **Rastreio de funil** — cada transição-chave do funil de CLT (escolheu CLT no menu →
   confirmou 3+ meses → completou os dados; e a mesma sequência pra quem entra pela campanha
   de WhatsApp) grava 1 linha em `funil_eventos` (`db.funilRegistrarEvento`, chamado via
   `logFunil()` nos pontos exatos em `server.js` — não é dedução por texto de mensagem, é
   evento explícito). A aba Funil (`GET /painel/api/funil?dias=7|30`) mostra a contagem de
   pessoas únicas por etapa e a taxa de conversão entre elas.
2. **Lembrete em 2 toques** (só nos passos `clt_3mais` e `campanha_clt_dados`, que são onde
   mais se perde lead — pedir 5 dados de uma vez assusta) — `LEMBRETE_MINUTOS`/`LEMBRETE_TEXTOS`
   agora aceitam um **array** por passo em vez de só um valor: primeiro toque em 15min (mesmo
   texto de sempre), segundo em 4h com um ângulo diferente (reduz o atrito — "pode mandar só
   nome e CPF primeiro" — em vez de repetir o mesmo pedido, que é o padrão que soa insistente).
   Todos os outros passos continuam com 1 toque só, sem mudança de comportamento. `fluxo_lembrete`
   no banco virou contador (0, 1, 2...) em vez de flag — qualquer mensagem nova da pessoa
   zera o contador (mesmo mecanismo de sempre), só quem fica em silêncio de verdade avança
   pro próximo toque.

---

## Configurar no Meta for Developers

1. App → **WhatsApp → Configuração**
2. **URL de Callback**: `https://SEU_DOMINIO/webhook`
3. **Token de Verificação**: o mesmo valor de `VERIFY_TOKEN`
4. Clique em **Verificar e Salvar**
5. Assine o campo: `messages`

---

## Rotas

| Rota                                                          | Descrição                                  |
|----------------------------------------------------------------|---------------------------------------------|
| `GET /webhook`                                                  | Verificação do Meta                         |
| `POST /webhook`                                                 | Recebe mensagens/status                     |
| `GET /painel`                                                   | Painel web (auth)                           |
| `GET /painel/api/numbers`                                       | Lista números configurados (auth)           |
| `GET /painel/api/inbox`                                          | Conversas de todos os números + Instagram juntas — usada pelo polling de notificação/indicador "tem novas" de cada aba (auth) |
| `GET /painel/api/conversations/:businessId`                     | Lista conversas de um número (auth)         |
| `GET /painel/api/conversations/:businessId/:phone/messages`     | Mensagens de uma conversa (auth)            |
| `POST /painel/api/conversations/:businessId/:phone/reply`       | Envia resposta de texto (auth)              |
| `POST /painel/api/broadcast/:businessId`                        | Envio em massa via template (auth)          |
| `GET /media/:arquivo`                                           | Serve uma mídia salva (auth)                |
| `GET /webhook/instagram`                                        | Verificação do Meta (Instagram)             |
| `POST /webhook/instagram`                                       | Recebe comentários/DMs do Instagram         |
| `GET /privacidade`                                               | Política de privacidade (pública)           |
| `GET /termos`                                                    | Termos de uso (pública)                     |
| `GET /painel/api/instagram/perfil`                               | Perfil do Instagram conectado (auth)        |
| `GET /painel/api/instagram/insights`                             | Métricas do último post (auth)              |
| `POST /painel/api/instagram/reset-boasvindas`                    | Limpa quem já recebeu boas-vindas (auth)    |
| `GET /painel/api/instagram/diagnostico`                          | Testa basic/manage_comments/manage_messages de verdade, sem precisar de token (auth) |
| `POST /painel/api/instagram/importar-historico`                  | Importa DMs anteriores ao deploy da gravação automática (idempotente — auth) |
| `GET /painel/api/instagram/comentarios`                          | Comentários do último post (auth)           |
| `GET /painel/api/instagram/conversas`                            | Lista conversas (DMs) do Instagram via Graph API — bruta, sem texto; não usada mais pelo painel, as DMs de verdade vêm por `/painel/api/inbox` (auth) |
| `GET /painel/api/ads/campanhas`                                  | Lista campanhas de anúncios com métricas (auth) |
| `POST /painel/api/ads/:id/status`                                | Pausa/ativa campanha, conjunto ou anúncio (auth) |
| `POST /webhook/telegram`                                          | Recebe updates do bot do Telegram (`/start`, contato compartilhado) |
| `GET /painel/api/telegram/contacts`                               | Lista contatos captados pelo bot do Telegram (auth) |

### Interface do painel (`public/painel.html`)

Redesenhado em 26/06/2026 para um layout minimalista (paleta neutra/terracota, sem
dependências novas — continua HTML/CSS/JS puro, sem build step) com uma navegação lateral
de ícones que troca entre três telas dentro da mesma página:

- **💬 Conversas** — lista de conversas + chat, com uma aba por conta no topo: cada número de
  WhatsApp configurado (cada um com seu próprio fluxo de atendimento automático — Felizcred e
  Cota Certa são contas/fluxos diferentes) e agora também uma aba **Instagram** (12/08/2026),
  já que as DMs passaram a ser gravadas de verdade (ver abaixo). Trocar de aba troca a lista e
  quem recebe a resposta — chat, status, nota e busca funcionam igual nas duas. Envio de
  imagem continua exclusivo do WhatsApp (a API de DM do Instagram usada aqui só manda texto).
  Envio em massa continua em modal, com um seletor de "Enviar pelo número" (só WhatsApp,
  broadcast usa template — Instagram não entra nessa).
- **📸 Instagram** — perfil conectado, métricas do último post e comentários do último post,
  botão de resetar boas-vindas. As DMs saíram daqui (ver acima).
- **📊 Ads Manager** — lista de campanhas (era um modal antes, agora é página própria),
  pausar/ativar.
- **📨 Telegram** — lista de contatos (leads) captados pelo bot, com telefone, username e
  parâmetro de origem (campanha) quando disponível.

**Como as DMs do Instagram são gravadas**: usam as MESMAS tabelas `conversations`/`messages`
do WhatsApp, com `business_number_id` fixo `"instagram"` (ver `logInstagramInbound`/
`logInstagramOutbound` em `server.js`) — por isso todas as rotas de conversa
(`/painel/api/conversations/:businessId/...`) já funcionam pra Instagram sem rota nova,
bastando passar `businessId=instagram`. Responder requer a permissão
`instagram_manage_messages` aprovada (Acesso Avançado) — cheque com
`/painel/api/instagram/diagnostico` antes de confiar no botão de resposta (ver status dessa
aprovação na seção "Status da Análise do App" mais abaixo — foi aprovada em 18/07/2026).

**Importante — a gravação só vale pra DMs a partir do deploy**: quem já tinha conversas
antes disso (ex.: os 25 threads que o diagnóstico já lia via API em 18/07) não aparece
sozinho na aba Instagram — a aba fica vazia até alguém importar. Botão **"Importar DMs
existentes"** na tela 📸 Instagram (rota `POST /painel/api/instagram/importar-historico`,
função `instagramImportarHistorico` em `server.js`) busca todas as conversas via
`ig.getConversas()` + `ig.getMensagensConversa()` (que lê o texto de cada thread — a
`getConversas()` sozinha só traz participantes/data, sem corpo de mensagem) e grava o que
ainda não existe, usando o id nativo da mensagem do Instagram (`msg.id`, coluna
`wa_message_id` — nome herdado do WhatsApp mas guarda o id de qualquer canal) pra não
duplicar quem já chegou por webhook. Idempotente, pode clicar de novo à vontade.

**Notificações de mensagem nova** — botão 🔔 no cabeçalho da caixa de entrada pede permissão
de notificação do navegador (`Notification` API). Com permissão concedida, toda mensagem
recebida (em qualquer número configurado em `PHONE_NUMBERS_JSON` ou no Instagram, mesmo sem
a aba aberta) dispara uma notificação do navegador e marca um indicador visual (bolinha
laranja) no ícone 💬 do menu lateral; clicar na notificação leva direto pra conversa.
Implementado via polling de 5s (`verificarNovasMensagens` em `painel.html`) comparando
`last_message_at`/`last_direction` de `/painel/api/inbox` — precisou adicionar
`last_direction` na query `listConversations` em `db.js` pra saber se a última mensagem foi
recebida (não notifica para mensagens que você mesmo enviou). Funciona só com a aba do
navegador aberta (sem service worker / push em segundo plano).

Se quiser ir além de HTML/CSS/JS puro no futuro (ex.: migrar para React/Tailwind/shadcn),
isso é uma mudança de arquitetura grande (build step novo, mudar como `server.js` serve os
arquivos) — converse com o usuário antes, não assuma.

## Site: Unnotech na frente, Facta em paralelo (27/10/2026)

No chat do site (CLT), o cadastro abre primeiro a **Unnotech** (link de autorização no chat; precisa de e-mail do cliente, senão cai no caminho antigo: Facta primeiro). Quando a Unnotech confirma a autorização, o chat avisa que a análise leva uns minutos e o servidor pede também a autorização da **Facta** por WhatsApp. Depois de 5 segundos, a Facta passa a ser conferida junto com a Unnotech (a cada 15 s, pelo verificador de 1 min ou pela tela do cliente); **quem liberar valores primeiro é mostrado**. Estado da Facta em `site_chat_clt.facta_paralelo_json` (`aguardando`, `descartada`, `facta_venceu`, `facta_assumiu`, `negativa`, `indisponivel`). Se a Unnotech desiste (sem margem, sem oferta) e a Facta ainda não autorizou, a espera passa a ser só pela Facta (6 h). Celular de outro CPF na Facta → segue só com a Unnotech, sem falar da Facta.

- Chats abertos do mesmo cliente (celular ou CPF): ao iniciar um novo, os antigos são encerrados (`siteChatEncerrarDuplicados`) e ficam no histórico.
- O verificador de 1 min também acompanha Unnotech em andamento (12 h) e Facta aguardando autorização (6 h), sem depender da aba do cliente aberta.
- Painel: cartão (pipeline e lista de conversas) do cliente que recebeu o link de autorização **pisca em laranja** até autorizar.
- Teste local: `bash e2e-local/rodar.sh` roda os dois testes em sequência, cada um com servidor e banco novos: `driver-unno-primeiro.js` (fluxo atual, 21 verificações) e `driver.js` (cenários válidos nos dois caminhos, 12 verificações). `DRIVER=<arquivo>` roda só um.

## App de simulação `/app/` (28/10/2026) — substitui o chat como porta de entrada

Página estática `felizcred-site/app/` (`index.html`, `app.js`, `app.css`), noindex. Conversa com a mesma API `/site-chat/*` do servidor.

- **Entrada:** `https://www.felizcred.com.br/app/` (`?p=clt|fgts` ou `?novo=` escolhe o produto, `?wa=` preenche o celular, `?t=<token>` abre pela chave de acesso do e-mail/WhatsApp, `?embed=1` modo lateral). Os links do bot do WhatsApp (`linkChatConsignado`) e os de e-mail/rastreio (`trackingUrl`, "Salvar minha simulação") já apontam para o app. A página antiga `/minha-simulacao/` continua funcionando para links já enviados.
- **Computador:** `felizcred-site/app-drawer.js` (carregado no `index.html`) abre o app numa **gaveta ao lado** (iframe `?embed=1`) ao clicar em qualquer `[data-open-chat]` ou no balão do Felipe; **celular:** abre a página inteira.
- **Fluxo CLT:** Unno na frente (link de autorização) + Facta em paralelo (WhatsApp) — ver seção anterior; duas caixas com o andamento de cada banco, simulador (prazo + parcela) quando há condições, popup de dados enxuto (padrões preenchidos pelo servidor em `padroesProposta`), proposta e assinatura. **Fluxo FGTS:** consulta → autorização dos 3 bancos no app do FGTS (se precisar) → oferta única → dados → proposta. O motivo cru da recusa do banco fica em `facta_worker_json.motivo_recusa` e aparece na tela.
- **"Login" salvo:** nome/CPF/celular/e-mail ficam no navegador (`felizcred_app_login_v1`). Com ele, a tela de boas-vindas inicia CLT ou FGTS com **um toque**; o menu (avatar) tem "Nova simulação", "Trocar meus dados" e "Sair deste aparelho". Sessão sem uso há **3 dias** recomeça sozinha (aviso na tela), exceto se já existe proposta gerada (para não perder o link de assinatura).
- **Chat de ajuda:** botão de balão no app. Mostra "Você está em: <etapa>" e atalhos por etapa. Conversas abertas por `/app/` (`ehConversaApp`, pela `page_url`) **não recebem mensagens automáticas** de etapa (`mensagemFluxo`) nem resposta de IA: o servidor responde só com a dica da etapa (`dicaEtapaApp`, no máximo a cada 3 min) e marca atendimento humano.
- **Painel:** o cartão de andamento da conversa do site aparece para Unno, Facta e FGTS e lista as **condições mostradas ao cliente** (valores) nas etapas de oferta e de dados; cartão laranja piscando no pipeline/lista enquanto o cliente não autoriza.
- **Prévia sem consultar nada:** `/app/?demo=autorizar|analisando|whatsapp|ofertas|dados-unno|dados-facta|proposta|sem|fgts-consulta|fgts-autorizar|fgts-oferta|fgts-sem|entrada`.
- **Testes locais:** `e2e-local/` (mocks da Unno incl. FGTS e da Facta; `DRIVER=driver-unno-primeiro.js bash e2e-local/rodar.sh`). O que **não** foi testado com banco real: geração de proposta na Facta, Unno/FGTS reais.
- **Pendências combinadas:** religar WhatsApp de retomada só com ordem do dono (por padrão, e-mail); decidir se a Facta aceita cadastro sem conta bancária (hoje conta + chave Pix são obrigatórias).
- **Link da Unno demora (observado em 28/10):** a Unnotech nem sempre devolve o `consent_url` na criação; ele pode levar minutos. O app mostra "Preparando o link…" com pontos pulsando, o servidor confere a cada 2 s enquanto o link não existe e, **passados 20 s sem link, a Facta já é pedida por WhatsApp** (fluxo paralelo) para o cliente não ficar parado. Botão de **Ajuda** fixo embaixo (não mais no topo).
- **Experiência (28/10, 2ª rodada):** a página da Unno ("Autorização já concedida") é de terceiros e não volta para o site; por isso, ao tocar em "Autorizar agora" o app mostra "Aguardando você autorizar" (feche a aba da Unno para voltar), segue sozinho e, se avançar com a aba escondida, muda o título da aba para "✅ Atualizado". **Troca de produto:** seletor "Consignado CLT | Antecipar FGTS" no topo das telas do app (pede confirmação se a simulação atual já tem condições/proposta), cartão "Quer simular o outro produto?" quando não há condições ou já há proposta, e atalho "Simular CLT/FGTS agora" no chat. **Chat:** se o cliente escreve de outro produto (ex.: está no CLT e digita "fgts"), o servidor marca `produto_tag` da conversa e orienta o botão do outro produto (`querFgts/querClt` no handler do app). Iniciar outro produto encerra o chat antigo do mesmo celular/CPF, **exceto** os que já têm proposta em andamento.

### App /app/ — regras fixas (28/10, noite)
- **A simulação nunca abre sozinha**: `/app/` direto redireciona para `/?abrirapp=1&…` (site com a lateral/tela por cima; no celular dá para minimizar e ver o site). Só `?embed=1` (iframe do site), `?espelho=1` (painel) e `?demo=` abrem a página crua. No localhost o redirecionamento é desligado (testes).
- **FGTS sem condição = bloqueado por 12 meses** (Caixa: uma antecipação por ano): `fgts-start` responde 422 `fgts_ja_consultado` se o CPF tem FGTS `sem_oferta` no site ou o telefone tem a tag "FGTS já consultado"; a conversa vazia é encerrada e o cliente é orientado ao CLT.
- **Tags automáticas**: simulação sem margem/oferta/reprovada (Unno só depois da Facta negar) → "Não aprovado" (tira "Interessado"); FGTS sem oferta também → "FGTS já consultado". Gancho `db.definirAoAtualizarClt` → `marcarNaoAprovadoSite`. Recusa depois de oferta liberada é manual.
- **Painel "Como o cliente viu"**: iframe `felizcred.com.br/app/?espelho=1` recebe o `clt` por postMessage (origem `meuwhats.onrender.com`) e mostra a tela exata, só leitura.
- **Política da Facta antes de mostrar valores** (28/10): na Facta em paralelo, cada prazo (maior valor) passa por `analisarPolitica` antes de aparecer; prazo reprovado some e, se todos reprovam, vira "negativa/politica_reprovada" (Unno segue). Se a Facta não responder, mantém os valores e a conferência final continua no `select-offer`.
- **Aviso de link pronto no WhatsApp** (28/10): quando o link da Unno sai e o cliente do app NÃO está com a tela aberta (sem consulta de status nos últimos 20 s), manda 1 mensagem com o botão "Autorizar agora" (`/app/?t=<token>`, volta direto à tela). Só texto livre dentro de 23 h da última mensagem do cliente; cliente online = não envia e marca como tratado (`link_avisado` no blob). Função `avisarLinkProntoNoWhatsApp`.

### App /app/ e Unno — ajustes de 29/10/2026
- **Oferta na hora:** `site-unnotech.js` (`avancar`) mostra as ofertas assim que a primeira financeira libera valor, mesmo com `quotes_pending > 0` (antes esperava todas e o cliente ficava em "analisando"; caso Ana Paula, 24 min parada com `OFFERS_AVAILABLE`). Sem oferta válida e com cotação pendente, segue esperando. Limite conhecido: oferta que chegar depois NÃO entra na tela já aberta. Teste: cenário [G] em `e2e-local/driver-unno-primeiro.js` (22/22; `driver.js` 12/12).
- **Aviso do Facta (app.js `avisoFacta`):** com Unno sem link + Facta já enviado por WhatsApp (`parallelFacta=aguardando`), aparece um aviso com fundo leve ao lado do botão Ajuda por **6 s**, 1 vez por conversa (`localStorage fc_aviso_facta_<id>`), e a tela rola sozinha até o cartão do Facta (`data-banco="facta"`). Prévia: `/app/?demo=preparando`.
- **"Role para ver mais" (`.ap-mais`):** pílula fixa no canto inferior esquerdo enquanto há conteúdo abaixo (falta > 90 px); some perto do fim; oculta no modo espelho do painel.
- **Link da Unno:** a Unno processa em segundo plano (POST responde 202) e a doc cita webhook, mas a página dos eventos não foi achada. Não dá para pré-gerar o link: abrir a consulta precisa de CPF e conta na cota (100/dia) e acontece em "Simular agora" (consentimento). Pendente (não feito, aguarda o dono): registrar o tempo até o link sair; adiantar o Facta de 20 s para ~8 s (`sincronizarSiteChatClt` em `server.js`).

## Kit do chat do site para a Especitá (28/10/2026)
Pasta `kit-chat-site-especita/` (somente leitura para a Especitá): chat do site como canal `"site"` do painel, com código genérico, guias de integração e de isolamento, prompt pronto e teste de fumaça. Sem segredos, IDs ou domínios. Nada foi alterado no projeto da Especitá; a integração é feita na conversa da pasta `whatsapp especita`. Entrada: `kit-chat-site-especita/LEIA-ME.md`.

## Economia de banda do Render (31/10/2026)
Outubro fechou em 7,81 GB (métrica oficial: API do Render, `GET /v1/metrics/bandwidth`; `RENDER_API_KEY` no `.env`). Cerca de 40% era consumo parado (4–7 MB/h de madrugada) das consultas dos relógios ao Turso. Ajustes:
- **Filas com hora marcada** (broadcast, e-mail, retornos, posts): `db.filaTemAlgoDevido(nome)` guarda em memória a hora do próximo item e só consulta o banco a partir dela; INSERT/UPDATE/DELETE na tabela marca "sujo" e recalcula; recalcula também a cada 3 h (escrita por script local). Sem item pendente, custo zero. Posts: checam uma vez no boot e só voltam a consultar quando se agenda outro.
- **E-mail:** tick de 90 s, lote de até 50 por rodada numa consulta (`emailProximosDevidos`/`emailMarcarLote`), orçamento de 1000 consultas/dia (`emailOrcamentoEsgotado`); os disparos saem em rajadas de até 50 por rodada.
- **Lembretes de fluxo parado:** só relê o banco quando um passo de fluxo muda, quando chega a hora do próximo lembrete calculado ou a cada 10 min.
- **Acompanhamento Facta do chat do site:** não consulta enquanto a última resposta foi vazia e não houve escrita em `site_chat_clt`; 22h–6h (Brasília) roda a cada 5 min.
- **banda.js:** totais em memória, grava a cada 10 min (30 min de madrugada); antes lia e gravava a cada 2 min e o próprio tráfego realimentava a contagem.
- **Mídia de cliente:** `GET /media/:arquivo` redireciona para URL assinada do R2 (1 h), sem passar pelo Render; webhook duplicado da mesma mensagem não baixa/sobe de novo; acima de 25 MB não salva (mensagem "[mídia grande demais...]").
Conferir depois do deploy: madrugada deve cair de 4–7 MB/h para 1–2 MB/h na métrica do Render.

### Nexus — fluxo "prospecção ativa" (19/11/2026)
Fluxo dinâmico id 6 ("Nexus - prospecção ativa", INATIVO) para quem responde aos templates `inicio_bom_dia`/`inicio_boa_tarde`:
proposta (botões) → formulário (Flow nome/cargo/clínica) → 3 perguntas → encerramento. Criado por `nexus-anuncios/fluxo-prospeccao.js`.
Usar: conectar a ele na Campanha do painel, ou no contato "Reabrir fluxo" e escolher. Novas ações do motor: nó `acao` com `campo` ("Nome|valor"),
`aviso_lead` (nota "NOVO LEAD QUALIFICADO" + pipeline em_atendimento); nó `mensagem` com `acao_tipo` `bloquear` (para de mensagear) ou
`chamar_humano` (texto livre = "vou chamar o Felipe", pausa o robô 24h). "Parar" sozinho também descadastra.
Pendente: envio do aviso a outro número/grupo e planilha Google Sheets (sem destino/credencial definidos); texto da proposta na versão segura.

## Fluxos do WhatsApp da Nexus (29/11/2026)

Criados por `nexus-anuncios/fluxo-raiox.js`; os fluxos antigos ficam no banco, inativos. "Nexus - Raio-X do anúncio" é o
padrão do número (explica o Raio-X, 4 perguntas, tag "Anúncio Raio-X", termina em "Em atendimento"). Palavras-chave:
`quero o raio-x`/`quero o raio x` (também com `!` e `.`), `quero as 50 mensagens`, `quero o guia`/`guia`. O agendamento é
manual, pela equipe (sem Google Agenda). Texto livre onde se esperava um botão pausa o robô 24 h e deixa nota. O Guia manda
os links no texto, porque o nó de fluxo não envia botão de link. A frase `Quero o Raio-X` é a mensagem preenchida do
anúncio: não mudar sem mudar o anúncio.

**Anúncio (30/11/2026, substitui o padrão descrito acima):** quem vem do anúncio entra em "Nexus - anúncio (igual ao
disparo)" (`nexus-anuncios/fluxo-anuncio.js`), cópia do fluxo de prospecção com a tag "Anúncio Raio-X". Ele é o padrão do
número e assumiu as palavras-chave `quero o raio-x` e os botões "Quero o Raio-X". Mudança de texto no disparo precisa ser
repetida nele.

**Prospecção (30/11/2026):** "Nexus - prospecção v2" (`nexus-anuncios/fluxo-prospeccao-v2.js`) só abre para contato marcado
com `fluxo_passo = aguardando_fluxo_<id>` (campanha conectada ao fluxo): a primeira resposta recebe quem somos, a foto
(`clientes/nexus-prova-clinica.png` no R2, cópia coberta) e a chamada com botões. Nós de fluxo que enviam e seguem sozinhos:
`acao_tipo` `seguir`, `imagem` (chave do R2) e `link` (`Botão|URL`). A foto é conversa de cliente: precisa de autorização
antes de envio a terceiros.

## Raio-X do site da Nexus (26/11/2026)

A página `nexussite-br.vercel.app/raio-x/` envia as respostas para `POST /raiox` (`sendBeacon`, texto com JSON, só com essa
origem; se o site mudar de domínio, trocar `ORIGEM` em `raio-x.js`). Quando chega no número da Nexus a mensagem com
`Código: RX-XXXXXX` (no 3150-0090 ou no 3180-4984), o painel grava uma nota amarela (`direction="note"`, `type="nota"`, nunca enviada ao cliente), põe a
tag "Raio-X", manda uma saudação (única mensagem automática; texto em `saudacao` de `raio-x.js`), pausa o robô por 24 h e
marca `fluxo_passo="raiox_atendimento"`, que impede o menu da campanha e os lembretes depois disso. A mensagem sem código do botão "fazer com um especialista" recebe resposta própria, a mesma tag e a mesma pausa (sem nota). Quem tem a tag "Raio-X" não recebe o convite de 7 minutos. Teste: `node --test tests/raio-x.test.cjs`. As respostas ficam na tabela `raiox_respostas` por 30 dias; a nota fica na conversa.
Limites da rota pública: 6 KB, 5 envios por minuto por IP e 100 por hora no total.

## Número reserva da Nexus: (47) 3150-0090 (01/12/2026)

- `phone_number_id` 1519956041191918, na mesma WABA da Nexus (2241797536694166). Nome de exibição "Nexus" em análise.
- 01/12/2026: o Raio-X passou a ser todo neste número (o site já o abre). Modelos seguem bloqueados nele: a trava só libera o 3180-4984.
- No painel: "Nexus 3150 (reserva)" em `PHONE_NUMBERS_JSON` (Render). Cópia anterior em `Documents\backup-PHONE_NUMBERS_JSON-2026-12-01.json`.
- Etiquetas e fluxos 9–12 copiados (viraram 13–16; o 16 é o padrão) com as palavras-chave: `nexus-anuncios/copiar-para-numero-novo.js`.
- Perfil (descrição, categoria, site, Instagram): `nexus-anuncios/preencher-perfil-numero-novo.js`.
- Registrado em 01/12/2026 (status `CONNECTED`) pela janela `nexus-anuncios/registrar-numero-janela.pyw`, com o PIN digitado pelo usuário. Foto e recado aplicados depois do registro.
- Anúncios (01/12): conjunto `120251337803120006` "SC | Raio-X | WhatsApp 3150-0090 | até sex 04/12 15h", artes 10/01/02, **PAUSADO** (`nexus-anuncios/anuncios-numero-novo.js`). Ao publicar, pausar o conjunto antigo `120251319712720006` (a verba do novo é o saldo dele) e reajustar `lifetime_budget` ao saldo do momento.

## Anúncio Nexus: página do Raio-X e convite após 7 minutos (01/12/2026)

- "Quero o Raio-X" (fluxos 12 e 16): saudação curta → chamada com botão para `/raio-x/` → 7 min → convite com [Agendar | No momento não]. A foto de prova saiu desse fluxo (o disparo, 11/15, não mudou). Script: `nexus-anuncios/fluxo-anuncio-pagina.js`.
- Nó novo no motor: `tipo 'acao'`, `acao_tipo 'esperar'`, `acao_valor` = minutos. Fica na tabela `fluxo_agendado` (sobrevive a deploy). Não segue se o bot estiver pausado ou se a conversa tiver mudado de passo.
- 01/12: o botão de WhatsApp da página passou a abrir o 3150-0090.
- 03/12: **fluxo do disparo do 3150** (id 15, "Nexus - prospecção v2", inativo: só abre para contato de campanha): quem responde ao modelo recebe primeiro a pergunta do concorrente com [Conhecer a Nexus] (segue a apresentação, a foto e o convite de antes) e [Ver o Raio-X] (botão para a página, rastreado). Script `nexus-anuncios/fluxo-disparo-botoes.js`; para desfazer, `UPDATE fluxos_dinamicos SET no_inicial_id = 127 WHERE id = 15`. O fluxo 11 (3180) não mudou.
- 03/12: **disparo do 3150** (`nexus-anuncios/agendar-disparo-3150.js`, 66 contatos, 09:47 a 19:00, 1 a cada 8 min 30 s; campos Clínica e Cidade em `preencher-campos-disparo.js`). Respostas ao modelo (contato em `aguardando_fluxo_N`, números da Nexus; `saudacao-automatica.js`): (1) boas-vindas/ausência automática da clínica não dispara o fluxo: ganha a etiqueta "Resposta automática" e, 1 a 2 min depois, o Felipe se apresenta em 3 mensagens curtas, no estilo do usuário (minúsculas, sem textão; `introducaoAposAutomatica`), terminando em "quem cuida da parte de marketing aí? queria marcar uma conversa rapidinha de 20 min essa semana"; (2) pergunta de cortesia ("tudo bem?", até 60 caracteres) recebe, 45 a 90 s depois, a resposta do Felipe com o nome da clínica, também se vier depois da mensagem dos botões (fluxos de prospecção 11 e 15, `FLUXOS_PROSPECCAO_NEXUS` em server.js). Nos dois casos o passo vira `raiox_atendimento`, o robô pausa 24 h e a conversa segue com a equipe. Para mandar a apresentação a quem já tinha resposta automática: `nexus-anuncios/apresentar-apos-automatica.js "<ISO desde>" [--enviar]` (sem `--enviar` só lista). O `ACCESS_TOKEN` do `.env` local está vencido; o válido fica no Render. Agendar por script direto no banco não avisa o servidor: a fila só enxerga depois de um reinício (cache de até 3 h).
- 03/12: **rastreio do clique** em "Responder o Raio-X". O botão abre `/r/<token>` (tabela `link_rastreio`, 60 dias), que registra o clique, põe a etiqueta "Abriu o Raio-X", grava uma linha na linha do tempo (só no primeiro clique) e redireciona para a página. Só vale para o link exato `/raio-x/`; vale para quem recebe o fluxo daqui para frente. O WhatsApp não informa clique em botão de link, e o que a pessoa faz dentro da página só chega ao painel no fim, pelo código. Código em `raio-x.js` (`linkRastreado`, `registrarClique`).
- 01/12: **publicado** a pedido ("ative tudo"): conjunto `120251337803120006` ATIVO com as 10 artes e R$ 66,65 até 04/12 15h; conjunto antigo `120251319712720006` pausado.

## Instagram @nexusssites: automações do Raio-X (01/12/2026)

Feitas no Meta Business Suite (Caixa de Entrada → Automações), não no painel: resposta automática à primeira mensagem, "Comentar para enviar mensagem - Raio-X comentario" (raio-x, raio x, raiox, quero) e pergunta frequente "Quero o Raio-X" no Instagram. O texto tem o link de `/raio-x/` e o WhatsApp do 3150-0090. Business Suite não tem a espera de 7 minutos. O link da bio só muda pelo celular (ainda apontava para o 3180-4984).

## Instagram da Nexus no painel (01/12/2026)

- Canal `instagram_nexus` ("Instagram Nexus", empresa Sites Nexus). Código em `instagram-nexus.js`; o webhook separa pela conta (`17841450714215905`), então evento da Nexus nunca passa pelas respostas da FelizCred.
- Fluxo criado por `nexus-anuncios/fluxo-instagram.js` (cópia do fluxo 16, editável no painel): saudação, chamada com botão para o Raio-X, convite após 7 minutos; "Agendar" pergunta o período. Começa por direct novo, palavra "raio x"/"quero", menção ou resposta de story. Comentário com a palavra: uma mensagem privada com botão e resposta pública.
- Curtida e novo seguidor: a Meta não permite enviar mensagem.
- Variável no Render: `INSTAGRAM_NEXUS_ACCESS_TOKEN` (token "Login do Instagram", gerado no app da Meta; vale cerca de 60 dias e precisa ser renovado).
- Renovar: gerar o token no app e colar em `nexus-anuncios/colar-token-instagram.pyw` (grava o token e `INSTAGRAM_NEXUS_TOKEN_DATA`). O painel manda e-mail nos dias 50, 55, 58 e 59, às 9h (destino `NEXUS_AVISO_EMAIL`, padrão salvador.felipee@gmail.com).
- Situação (01/12): token colado (vence ~30/01/2027), webhook assinado e testado com @felippeeff (saudação, chamada e convite após 7 min chegaram). Falta: teste com uma conta que não esteja no app e, depois disso, desligar as 3 automações do Meta Business Suite para não responder duas vezes.
- Pendência encontrada: o `INSTAGRAM_ACCESS_TOKEN` atual da FelizCred (usuário do sistema) não tem permissão de mensagens, então o direct da FelizCred não é lido nem respondido pelo painel.
