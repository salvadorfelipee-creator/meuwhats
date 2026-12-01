// 01/12/2026: quem manda "Quero o Raio-X" recebe saudação curta, a chamada com botão para a página do Raio-X e,
// 7 minutos depois, o convite para agendar (o mesmo de antes). Vale nos dois números: fluxos 12 (3180) e 16 (3150).
// O disparo (fluxos 11/15) não muda. Rodar só depois do deploy com o nó 'esperar'. Uma vez por fluxo.
// Uso: node --env-file=.env nexus-anuncios/fluxo-anuncio-pagina.js
const { createClient } = require("@libsql/client");

const SAUDACAO = "Oi! 👋 Aqui é da *Nexus*. Que bom que você quer o *Raio-X gratuito*!";
const CHAMADA =
  "*Quer descobrir por que seu concorrente tem pacientes na agenda todos os dias e está sempre postando?*\n\n" +
  "Vamos identificar os gargalos que impedem você de ser referência na sua cidade. Responda ao Raio-X e veja as soluções que nossa equipe vai apresentar.";
const BOTAO = "Responder o Raio-X|https://nexussite-br.vercel.app/raio-x/";
const MINUTOS = "7";

const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const um = async (sql, args) => (await q.execute({ sql, args })).rows[0];
const criar = async (fluxo, tipo, texto, acao, valor, proximo) =>
  Number((await q.execute({
    sql: "INSERT INTO fluxo_nos (fluxo_id, tipo, texto, acao_tipo, acao_valor, proximo_no_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [fluxo, tipo, texto, acao, valor, proximo, Date.now()],
  })).lastInsertRowid);

(async () => {
  for (const id of [12, 16]) {
    const inicial = await um("SELECT n.* FROM fluxos_dinamicos f JOIN fluxo_nos n ON n.id = f.no_inicial_id WHERE f.id = ?", [id]);
    if (inicial.acao_tipo !== "seguir") throw new Error(`fluxo ${id}: começo inesperado`);
    if (await um("SELECT 1 AS x FROM fluxo_nos WHERE fluxo_id = ? AND acao_tipo = 'esperar'", [id])) {
      console.log("fluxo", id, "já ajustado");
      continue;
    }
    const foto = await um("SELECT * FROM fluxo_nos WHERE id = ?", [inicial.proximo_no_id]);
    if (foto.acao_tipo !== "imagem") throw new Error(`fluxo ${id}: esperava a foto depois da saudação`);
    const convite = foto.proximo_no_id;
    const espera = await criar(id, "acao", null, "esperar", MINUTOS, convite);
    const chamada = await criar(id, "mensagem", CHAMADA, "link", BOTAO, espera);
    await q.execute({ sql: "UPDATE fluxo_nos SET texto = ?, proximo_no_id = ? WHERE id = ?", args: [SAUDACAO, chamada, inicial.id] });
    console.log(`fluxo ${id}: ${inicial.id} saudação -> ${chamada} chamada -> ${espera} espera ${MINUTOS} min -> ${convite} convite | antes: ${inicial.id} -> ${foto.id} (foto)`);
  }
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
