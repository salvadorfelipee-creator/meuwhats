// 03/12/2026: grava os campos "Clínica" e "Cidade" de cada contato do disparo do 3150 (usados na resposta do "tudo bem?",
// ver server.js e saudacao-automatica.js). Casa pelo telefone com as listas de nexus-site/leads. Pode rodar de novo.
// Uso: node --env-file=.env nexus-anuncios/preencher-campos-disparo.js
const fs = require("fs");
const path = require("path");
const { createClient } = require("@libsql/client");
const db = require("../db");

const LEADS = path.join(__dirname, "..", "..", "nexus-site", "leads");
const N3150 = "1519956041191918";
const CIDADES = [["Chapecó", "chapeco"], ["Florianópolis", "grande-florianopolis"], ["Joinville", "joinville"]];

function csv(arquivo) {
  const texto = fs.readFileSync(arquivo, "utf8").replace(/^﻿/, "");
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) { if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c; }
    else if (c === '"') aspas = true;
    else if (c === ";") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && texto[i + 1] === "\n") i++; linha.push(campo); campo = ""; if (linha.some((x) => x)) linhas.push(linha); linha = []; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas;
  return resto.map((l) => Object.fromEntries(cab.map((h, i) => [h, l[i] || ""])));
}
function celular(bruto) {
  let d = String(bruto || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return d.length === 11 && d[2] === "9" ? "55" + d : null;
}

(async () => {
  const mapa = new Map();
  for (const [cidade, pasta] of CIDADES) for (const l of csv(path.join(LEADS, pasta, "harmonizacao-todas.csv"))) {
    const fone = celular(l.Telefone);
    if (fone && !mapa.has(fone)) mapa.set(fone, { cidade, clinica: l.Nome.replace(/\s*\/\s*[^/]*-SC\s*$/i, "").trim() });
  }
  const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const fones = (await q.execute({ sql: "SELECT DISTINCT phone FROM broadcast_agendado WHERE business_id = ?", args: [N3150] })).rows.map((r) => String(r.phone));
  const campoClinica = await db.campoPersonalizadoEncontrarOuCriar(N3150, "Clínica");
  const campoCidade = await db.campoPersonalizadoEncontrarOuCriar(N3150, "Cidade");
  let feitos = 0, semLista = 0;
  for (const f of fones) {
    const d = mapa.get(f);
    if (!d) { semLista++; continue; }
    await db.conversationCampoDefinir(N3150, f, campoClinica, d.clinica);
    await db.conversationCampoDefinir(N3150, f, campoCidade, d.cidade);
    feitos++;
  }
  console.log(`contatos do disparo: ${fones.length} | campos gravados: ${feitos} | sem correspondência nas listas: ${semLista}`);
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
