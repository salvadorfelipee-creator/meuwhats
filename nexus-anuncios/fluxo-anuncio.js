// "Nexus - anúncio (igual ao disparo)" (30/11/2026): cópia do fluxo de prospecção (id 11) para quem chega do anúncio,
// com a tag "Anúncio Raio-X". Vira o padrão do número e assume as palavras-chave e os botões "Quero o Raio-X".
// Mudou o texto do disparo? Mude aqui também (são cópias). Uso: node --env-file=.env nexus-anuncios/fluxo-anuncio.js
const { createClient } = require("@libsql/client");
const db = require("../db");

const N = "1512976205221650";
const ORIGEM = 11, RAIOX_ANTIGO = 8, NOME = "Nexus - anúncio (igual ao disparo)";
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

(async () => {
  if ((await db.fluxoDinamicoListar(N)).some((f) => f.nome === NOME)) throw new Error("Já existe; nada foi alterado.");
  const origem = await db.fluxoDinamicoObter(ORIGEM);
  const antigo = await db.fluxoDinamicoObter(RAIOX_ANTIGO);
  const nos = await db.fluxoNosDoFluxo(ORIGEM);
  const opcoes = await db.fluxoOpcoesDoFluxo(ORIGEM);
  const tagProspeccao = String(await db.tagEncontrarOuCriar(N, "Prospecção ativa", "#EA580C"));
  const tagAnuncio = String(await db.tagEncontrarOuCriar(N, "Anúncio Raio-X", "#EA580C"));

  const fluxo = await db.fluxoDinamicoCriar(N, NOME);
  const mapa = new Map();
  for (const n of nos) {
    const valor = n.acao_tipo === "tag" && String(n.acao_valor) === tagProspeccao ? tagAnuncio : n.acao_valor;
    mapa.set(Number(n.id), await db.fluxoNoCriar({ fluxoId: fluxo, tipo: n.tipo, texto: n.texto, acaoTipo: n.acao_tipo, acaoValor: valor }));
  }
  for (const n of nos) {
    if (n.proximo_no_id) await sql.execute({ sql: "UPDATE fluxo_nos SET proximo_no_id = ? WHERE id = ?", args: [mapa.get(Number(n.proximo_no_id)), mapa.get(Number(n.id))] });
  }
  for (const o of opcoes) {
    await db.fluxoOpcaoAdicionar({ noId: mapa.get(Number(o.no_id)), botaoId: `an_${o.botao_id}`, botaoTitulo: o.botao_titulo, proximoNoId: mapa.get(Number(o.proximo_no_id)) });
  }
  const inicio = mapa.get(Number(origem.no_inicial_id));
  await db.fluxoDinamicoDefinirNoInicial(fluxo, inicio);
  await db.fluxoDinamicoAtivar(fluxo, N);
  const g = await sql.execute({ sql: "UPDATE fluxo_gatilhos SET fluxo_id = ? WHERE business_id = ? AND fluxo_id = ?", args: [fluxo, N, RAIOX_ANTIGO] });
  const b = await sql.execute({ sql: "UPDATE fluxo_opcoes SET proximo_no_id = ? WHERE proximo_no_id = ? AND botao_id IN ('m50_sim','guia_sim')", args: [inicio, antigo.no_inicial_id] });
  console.log(JSON.stringify({ fluxo, nos: nos.length, botoes: opcoes.length, gatilhos: g.rowsAffected, botoesRedirecionados: b.rowsAffected }));
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
