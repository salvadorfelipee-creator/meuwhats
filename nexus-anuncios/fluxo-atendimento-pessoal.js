// 22/12/2026: "Nexus - atendimento pessoal" do 3150-0090 (anúncios do Reel "só pergunta o preço").
// Sem resposta de robô sobre a Nexus: só 3 perguntas rápidas e passa para a equipe.
//   área (botões) -> "3 coisas rapidinho" -> 1) anúncios? (botões) -> 2) conta própria ou gestor? (só quem anuncia)
//   -> 3) o que mudaria? (texto livre) -> fecha e chama a equipe (fora do horário comercial avisa o expediente).
// Respostas ficam nos campos Área / Anúncios / Quem faz e na nota. Nasce INATIVO; refaz o fluxo se já existir.
// Ligar (vira o padrão do 3150, no lugar do 16): node --env-file=.env nexus-anuncios/fluxo-atendimento-pessoal.js --ativar
// Desfazer: UPDATE fluxos_dinamicos SET ativo = 1 WHERE id = 16; e ativo = 0 no novo.
const { createClient } = require("@libsql/client");
const db = require("../db");
// Padrão: 3150-0090. Com --3180 cria o mesmo fluxo no 3180-4984 (23/12/2026: lead do anúncio caiu lá).
const N = process.argv.includes("--3180") ? "1512976205221650" : "1519956041191918", NOME = "Nexus - atendimento pessoal";
const SEP = "\n---FORA-DO-HORARIO---\n"; // igual a SEP_FORA_HORARIO do server.js
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

const FECHA = "Anotado! 🙏 Agora é só aguardar: já vou te direcionar para o atendimento com um especialista." + SEP +
  "Anotado! 🙏 Nosso atendimento funciona em horário comercial (segunda a sexta, das 9h às 18h). Assim que abrir, um especialista fala com você por aqui.";

(async () => {
  const antigo = (await db.fluxoDinamicoListar(N)).find((f) => f.nome === NOME);
  let fluxo;
  if (antigo) { // refaz do zero (é inativo ou o mesmo fluxo): apaga nós e botões e recria
    fluxo = Number(antigo.id);
    await sql.execute({ sql: "DELETE FROM fluxo_opcoes WHERE no_id IN (SELECT id FROM fluxo_nos WHERE fluxo_id = ?)", args: [fluxo] });
    await sql.execute({ sql: "DELETE FROM fluxo_nos WHERE fluxo_id = ?", args: [fluxo] });
  } else fluxo = await db.fluxoDinamicoCriar(N, NOME);
  const tag = String(await db.tagEncontrarOuCriar(N, "Anúncio Reel", "#EA580C"));
  const no = (tipo, texto, acaoTipo, acaoValor, proximoNoId) => db.fluxoNoCriar({ fluxoId: fluxo, tipo, texto, acaoTipo, acaoValor, proximoNoId });
  const op = (noId, botaoId, botaoTitulo, proximoNoId) => db.fluxoOpcaoAdicionar({ noId, botaoId, botaoTitulo, proximoNoId });

  // 3) o que mudaria (texto livre) — duas versões: quem anuncia e quem não anuncia
  const q3a = await no("mensagem", "3️⃣ Se você pudesse mudar 2 coisas nos seus anúncios hoje, o que você acha que deveria ser mudado?", "chamar_humano", FECHA);
  const q3b = await no("mensagem", "3️⃣ Qual é hoje o maior desafio para trazer novos pacientes para a clínica?", "chamar_humano", FECHA);
  // 2) por conta ou gestor (só quem já anuncia)
  const cPropria = await no("acao", null, "campo", "Quem faz|Por conta própria", q3a);
  const cGestor = await no("acao", null, "campo", "Quem faz|Com gestor ou agência", q3a);
  const q2 = await no("mensagem", "2️⃣ Você faz por conta própria ou com um gestor de tráfego?");
  await op(q2, "ap_conta", "Por conta própria", cPropria);
  await op(q2, "ap_gestor", "Com gestor/agência", cGestor);
  // 1) anúncios
  const aJa = await no("acao", null, "campo", "Anúncios|Já faz", q2);
  const aSem = await no("acao", null, "campo", "Anúncios|Faz, sem resultados", q2);
  const aNao = await no("acao", null, "campo", "Anúncios|Não faz / quer fazer", q3b);
  const q1 = await no("mensagem", "1️⃣ Você já faz anúncio no Google Ads ou no Instagram Ads?");
  await op(q1, "ap_ja", "Já faço", aJa);
  await op(q1, "ap_sem", "Faço, sem resultado", aSem);
  await op(q1, "ap_nao", "Ainda não faço", aNao);
  const tres = await no("mensagem", "Antes de te direcionar para um especialista, me conta 3 coisas rapidinho 😊", "seguir", null, q1);
  // área
  const areas = {};
  for (const [id, nome] of [["od", "Odontologia"], ["es", "Estética"], ["ou", "Outra área"]]) areas[id] = await no("acao", null, "campo", `Área|${nome}`, tres);
  const inicio0 = await no("mensagem", "Oi! 👋 Aqui é da *Nexus*. Sua clínica é de qual área?");
  await op(inicio0, "ap_od", "Odontologia", areas.od);
  await op(inicio0, "ap_es", "Estética", areas.es);
  await op(inicio0, "ap_ou", "Outra área", areas.ou);
  // etiqueta + status antes de tudo
  const pipeline = await no("acao", null, "pipeline", "em_atendimento", inicio0);
  const inicio = await no("acao", null, "tag", tag, pipeline);
  await db.fluxoDinamicoDefinirNoInicial(fluxo, inicio);
  console.log("fluxo", fluxo, "pronto (inativo)");
  if (process.argv.includes("--ativar")) { await db.fluxoDinamicoAtivar(fluxo, N); console.log("ATIVADO como padrão de", N); }
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
