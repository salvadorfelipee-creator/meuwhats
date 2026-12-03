// 03/12/2026: no fluxo do disparo do 3150 (id 15, "Nexus - prospecção v2"), quem responde ao modelo recebe primeiro a
// pergunta do concorrente com 2 botões: [Conhecer a Nexus] segue a apresentação que já existia (foto + convite) e
// [Ver o Raio-X] manda o botão para a página (link rastreado pelo servidor). O fluxo 11 (3180) não muda.
// Uma vez só. Para desfazer: UPDATE fluxos_dinamicos SET no_inicial_id = 127 WHERE id = 15.
// Uso: node --env-file=.env nexus-anuncios/fluxo-disparo-botoes.js
const { createClient } = require("@libsql/client");
const db = require("../db");

const FLUXO = 15, INICIO_ANTIGO = 127, N = "1519956041191918";
const ABERTURA =
  "Oi! 👋 Aqui é da *Nexus*\n\n" +
  "*Quer descobrir por que seu concorrente tem pacientes na agenda todos os dias e está sempre postando?*\n\n" +
  "Vamos identificar os gargalos que impedem você de ser referência na sua cidade.";
const RAIOX =
  "O *Raio-X* é gratuito: você responde 35 perguntas, vê o gráfico da sua clínica e agenda uma chamada de vídeo com um especialista.";
const BOTAO_RAIOX = "Responder o Raio-X|https://nexussite-br.vercel.app/raio-x/";

const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

(async () => {
  const f = (await q.execute({ sql: "SELECT business_id, no_inicial_id FROM fluxos_dinamicos WHERE id = ?", args: [FLUXO] })).rows[0];
  if (!f || f.business_id !== N) throw new Error("fluxo 15 não é do número 3150-0090");
  if (Number(f.no_inicial_id) !== INICIO_ANTIGO) throw new Error(`início já mudou (${f.no_inicial_id}); nada foi alterado`);

  const raiox = await db.fluxoNoCriar({ fluxoId: FLUXO, tipo: "mensagem", texto: RAIOX, acaoTipo: "link", acaoValor: BOTAO_RAIOX });
  // Quem escreve em vez de tocar no botão vai para atendimento humano (mesmo padrão do fluxo do anúncio).
  const abertura = await db.fluxoNoCriar({ fluxoId: FLUXO, tipo: "mensagem", texto: ABERTURA, acaoTipo: "chamar_humano" });
  await db.fluxoOpcaoAdicionar({ noId: abertura, botaoId: "pr_ab_0", botaoTitulo: "Conhecer a Nexus", proximoNoId: INICIO_ANTIGO });
  await db.fluxoOpcaoAdicionar({ noId: abertura, botaoId: "pr_ab_1", botaoTitulo: "Ver o Raio-X", proximoNoId: raiox });
  await q.execute({ sql: "UPDATE fluxos_dinamicos SET no_inicial_id = ? WHERE id = ?", args: [abertura, FLUXO] });
  console.log(`fluxo ${FLUXO}: início ${INICIO_ANTIGO} -> ${abertura} | Conhecer a Nexus -> ${INICIO_ANTIGO} | Ver o Raio-X -> ${raiox}`);
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
