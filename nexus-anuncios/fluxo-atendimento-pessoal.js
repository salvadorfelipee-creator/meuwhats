// 22/12/2026: fluxo "Nexus - atendimento pessoal" do 3150-0090 (anúncios do Reel "só pergunta o preço").
// NENHUMA mensagem automática: etiqueta + "em atendimento" + nota para a equipe + robô pausado 24 h (acao 'pausar_humano').
// Nasce INATIVO. Para ligar (vira o padrão do número, no lugar do 16): node --env-file=.env nexus-anuncios/fluxo-atendimento-pessoal.js --ativar
// Para desfazer: UPDATE fluxos_dinamicos SET ativo = 1 WHERE id = 16; e ativo = 0 no novo.
const { createClient } = require("@libsql/client");
const db = require("../db");
const N = "1519956041191918", NOME = "Nexus - atendimento pessoal";
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
(async () => {
  const existente = (await db.fluxoDinamicoListar(N)).find((f) => f.nome === NOME);
  let fluxo = existente && Number(existente.id);
  if (!fluxo) {
    const tag = String(await db.tagEncontrarOuCriar(N, "Anúncio Reel", "#EA580C"));
    fluxo = await db.fluxoDinamicoCriar(N, NOME);
    const pausa = await db.fluxoNoCriar({ fluxoId: fluxo, tipo: "acao", acaoTipo: "pausar_humano", acaoValor: "🔔 Novo contato do anúncio do Reel. Responder pessoalmente (sem mensagem automática)." });
    const pipeline = await db.fluxoNoCriar({ fluxoId: fluxo, tipo: "acao", acaoTipo: "pipeline", acaoValor: "em_atendimento", proximoNoId: pausa });
    const inicio = await db.fluxoNoCriar({ fluxoId: fluxo, tipo: "acao", acaoTipo: "tag", acaoValor: tag, proximoNoId: pipeline });
    await db.fluxoDinamicoDefinirNoInicial(fluxo, inicio);
    console.log("criado fluxo", fluxo, "(inativo)");
  } else console.log("já existe", fluxo);
  if (process.argv.includes("--ativar")) { await db.fluxoDinamicoAtivar(fluxo, N); console.log("ATIVADO como padrão do 3150"); }
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
