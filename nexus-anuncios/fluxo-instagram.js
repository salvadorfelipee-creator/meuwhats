// 01/12/2026: copia o fluxo do anúncio (16, número 3150-0090) para o canal "instagram_nexus".
// Diferenças do Instagram: sem *negrito* (não é renderizado) e sem o formulário nativo do WhatsApp — "Agendar"
// pergunta o período com três botões. Roda uma vez (não faz nada se o canal já tem fluxo).
// Uso: node --env-file=.env nexus-anuncios/fluxo-instagram.js   (DESTINO_DB=file:... grava num banco de teste)
const { createClient } = require("@libsql/client");

const CANAL = "instagram_nexus";
const ORIGEM = 16;
const TEXTO_PERIODO = "Para agendar, qual período é melhor para você? 😊";

const origem = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const destino = process.env.DESTINO_DB ? createClient({ url: process.env.DESTINO_DB }) : origem;
const linhas = async (q, sql, args = []) => (await q.execute({ sql, args })).rows;
const inserir = async (sql, args) => Number((await destino.execute({ sql, args })).lastInsertRowid);

(async () => {
  if ((await linhas(destino, "SELECT 1 FROM fluxos_dinamicos WHERE business_id = ?", [CANAL])).length) {
    return console.log("o canal já tem fluxo; nada feito");
  }
  const fluxo = (await linhas(origem, "SELECT * FROM fluxos_dinamicos WHERE id = ?", [ORIGEM]))[0];
  const nos = await linhas(origem, "SELECT * FROM fluxo_nos WHERE fluxo_id = ?", [ORIGEM]);
  const opcoes = await linhas(origem, "SELECT o.* FROM fluxo_opcoes o JOIN fluxo_nos n ON n.id = o.no_id WHERE n.fluxo_id = ?", [ORIGEM]);

  // Só o que é alcançável a partir do começo (a foto, retirada do caminho, fica de fora).
  const usados = new Set();
  const visitar = (id) => {
    if (!id || usados.has(Number(id))) return;
    usados.add(Number(id));
    visitar(nos.find((n) => Number(n.id) === Number(id)).proximo_no_id);
    for (const o of opcoes) if (Number(o.no_id) === Number(id)) visitar(o.proximo_no_id);
  };
  visitar(fluxo.no_inicial_id);

  const nomeTag = {};
  for (const n of nos) {
    if (n.acao_tipo === "tag") nomeTag[n.acao_valor] = (await linhas(origem, "SELECT nome, cor FROM tags WHERE id = ?", [Number(n.acao_valor)]))[0];
  }

  const novoFluxo = await inserir("INSERT INTO fluxos_dinamicos (business_id, nome, ativo, no_inicial_id, created_at) VALUES (?, ?, 1, NULL, ?)", [
    CANAL,
    "Nexus - Instagram (igual ao anúncio)",
    Date.now(),
  ]);
  const mapa = {};
  for (const n of nos.filter((n) => usados.has(Number(n.id)))) {
    const formulario = n.tipo === "formulario";
    let valor = n.acao_valor;
    if (n.acao_tipo === "tag") {
      const { nome, cor } = nomeTag[n.acao_valor];
      const existente = (await linhas(destino, "SELECT id FROM tags WHERE business_number_id = ? AND nome = ?", [CANAL, nome]))[0];
      valor = String(existente?.id || (await inserir("INSERT INTO tags (business_number_id, nome, cor, created_at) VALUES (?, ?, ?, ?)", [CANAL, nome, cor, Date.now()])));
    }
    const texto = formulario ? TEXTO_PERIODO : n.texto && n.texto.replaceAll("*", "");
    if (texto && texto.length > 640) throw new Error(`nó ${n.id}: ${texto.length} caracteres (limite do botão é 640)`);
    mapa[n.id] = await inserir(
      "INSERT INTO fluxo_nos (fluxo_id, tipo, texto, acao_tipo, acao_valor, proximo_no_id, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)",
      [novoFluxo, formulario ? "mensagem" : n.tipo, texto, formulario ? null : n.acao_tipo, formulario ? null : valor, Date.now()],
    );
  }
  for (const n of nos) {
    // O formulário avançava ao ser enviado; aqui quem avança são os botões de período.
    if (mapa[n.id] && n.proximo_no_id && n.tipo !== "formulario") {
      await destino.execute({ sql: "UPDATE fluxo_nos SET proximo_no_id = ? WHERE id = ?", args: [mapa[n.proximo_no_id], mapa[n.id]] });
    }
  }
  for (const o of opcoes.filter((o) => mapa[o.no_id])) {
    await destino.execute({
      sql: "INSERT INTO fluxo_opcoes (no_id, botao_id, botao_titulo, proximo_no_id) VALUES (?, ?, ?, ?)",
      args: [mapa[o.no_id], `ig_${o.botao_id}`, o.botao_titulo, mapa[o.proximo_no_id]],
    });
  }
  await destino.execute({ sql: "UPDATE fluxos_dinamicos SET no_inicial_id = ? WHERE id = ?", args: [mapa[fluxo.no_inicial_id], novoFluxo] });
  console.log(`fluxo ${novoFluxo} criado em ${CANAL} com ${Object.keys(mapa).length} nós`);
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
