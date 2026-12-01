// 01/12/2026: número novo da Nexus, (47) 3150-0090. Copia etiquetas, fluxos 9-12 e palavras-chave do (47) 3180-4984.
// Roda uma vez (se o número novo já tiver fluxo, não faz nada). Não envia mensagem.
// Uso: node --env-file=.env nexus-anuncios/copiar-para-numero-novo.js
const { createClient } = require("@libsql/client");

const DE = "1512976205221650", PARA = "1519956041191918", FLUXOS = [9, 10, 11, 12];
const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

(async () => {
  const agora = Date.now();
  const tx = await q.transaction("write");
  const ler = async (sql, args = []) => (await tx.execute({ sql, args })).rows;
  const gravar = async (sql, args) => Number((await tx.execute({ sql, args })).lastInsertRowid || 0);
  try {
    if ((await ler("SELECT 1 FROM fluxos_dinamicos WHERE business_id = ? LIMIT 1", [PARA])).length) {
      console.log("o número novo já tem fluxos; nada a fazer");
      return await tx.rollback();
    }

    const tag = {};
    for (const t of await ler("SELECT * FROM tags WHERE business_number_id = ?", [DE])) {
      tag[t.id] = await gravar("INSERT INTO tags (business_number_id, nome, cor, created_at) VALUES (?, ?, ?, ?)", [PARA, t.nome, t.cor, agora]);
    }

    const fluxo = {}, no = {};
    const nos = [];
    for (const id of FLUXOS) {
      const f = (await ler("SELECT * FROM fluxos_dinamicos WHERE id = ? AND business_id = ?", [id, DE]))[0];
      if (!f) throw new Error("fluxo não encontrado: " + id);
      fluxo[id] = await gravar("INSERT INTO fluxos_dinamicos (business_id, nome, ativo, no_inicial_id, created_at) VALUES (?, ?, ?, NULL, ?)", [PARA, f.nome, f.ativo, agora]);
      for (const n of await ler("SELECT * FROM fluxo_nos WHERE fluxo_id = ? ORDER BY id", [id])) {
        const valor = n.acao_tipo === "tag" ? String(tag[n.acao_valor]) : n.acao_valor;
        no[n.id] = await gravar("INSERT INTO fluxo_nos (fluxo_id, tipo, texto, acao_tipo, acao_valor, proximo_no_id, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)", [fluxo[id], n.tipo, n.texto, n.acao_tipo, valor, agora]);
        nos.push(n);
      }
      nos.inicio = { ...nos.inicio, [id]: f.no_inicial_id };
    }

    // Segunda passada: religa os destinos (um botão pode apontar para nó de outro fluxo).
    const novo = (antigo) => {
      if (antigo == null) return null;
      if (!no[antigo]) throw new Error("destino fora dos fluxos copiados: " + antigo);
      return no[antigo];
    };
    for (const n of nos) {
      await tx.execute({ sql: "UPDATE fluxo_nos SET proximo_no_id = ? WHERE id = ?", args: [novo(n.proximo_no_id), no[n.id]] });
      for (const o of await ler("SELECT * FROM fluxo_opcoes WHERE no_id = ? ORDER BY id", [n.id])) {
        await gravar("INSERT INTO fluxo_opcoes (no_id, botao_id, botao_titulo, proximo_no_id) VALUES (?, ?, ?, ?)", [no[n.id], o.botao_id, o.botao_titulo, novo(o.proximo_no_id)]);
      }
    }
    for (const id of FLUXOS) {
      await tx.execute({ sql: "UPDATE fluxos_dinamicos SET no_inicial_id = ? WHERE id = ?", args: [novo(nos.inicio[id]), fluxo[id]] });
    }

    for (const g of await ler("SELECT * FROM fluxo_gatilhos WHERE business_id = ?", [DE])) {
      if (!fluxo[g.fluxo_id]) continue;
      await gravar("INSERT INTO fluxo_gatilhos (business_id, tipo, valor, fluxo_id, created_at) VALUES (?, ?, ?, ?, ?)", [PARA, g.tipo, g.valor, fluxo[g.fluxo_id], agora]);
    }

    await tx.commit();
    console.log("etiquetas:", Object.keys(tag).length, "| fluxos:", JSON.stringify(fluxo), "| nós:", Object.keys(no).length);
  } catch (e) {
    await tx.rollback();
    throw e;
  }
})().then(() => process.exit(0)).catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
