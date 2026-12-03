// 03/12/2026: agenda o disparo da prospecção pelo 3150-0090: 1 contato a cada 8 min 30 s, do 1º às 09:47 até as 19:00.
// Listas: nexus-site/leads/{chapeco,grande-florianopolis,joinville}/harmonizacao-todas.csv. Só celular; fora quem já
// foi abordado (e-mail enviado, disparo anterior ou conversa nos números da Nexus). Cada resposta cai no fluxo 15.
// Uso: node --env-file=.env nexus-anuncios/agendar-disparo-3150.js [aplicar]   (sem "aplicar" só mostra o plano)
const fs = require("fs");
const path = require("path");
const { createClient } = require("@libsql/client");

const LEADS = path.join(__dirname, "..", "..", "nexus-site", "leads");
const N3150 = "1519956041191918", N3180 = "1512976205221650", FLUXO = 15;
const PRIMEIRO = new Date("2026-12-03T09:47:00-03:00").getTime();
const FIM = new Date("2026-12-03T19:00:00-03:00").getTime();
const PASSO = 510 * 1000;
const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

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

/** Celular brasileiro: DDD + 9 + 8 dígitos. Fixo e número incompleto ficam de fora (não recebem WhatsApp). */
function celular(bruto) {
  let d = String(bruto || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return d.length === 11 && d[2] === "9" ? "55" + d : null;
}

const PRIORIDADE = (s) => (/sem site|s[oó] rede|s[oó] instagram|link ?bio/i.test(s) ? 0 : 1);

(async () => {
  const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const ja = new Set();
  for (const r of (await q.execute({ sql: "SELECT DISTINCT phone FROM broadcast_agendado WHERE business_id IN (?, ?)", args: [N3180, N3150] })).rows) ja.add(String(r.phone));
  for (const r of (await q.execute({ sql: "SELECT DISTINCT phone FROM conversations WHERE business_number_id IN (?, ?)", args: [N3180, N3150] })).rows) ja.add(String(r.phone));
  const emails = new Set();
  const pastaEmails = path.join(LEADS, "emails");
  for (const f of fs.readdirSync(pastaEmails).filter((x) => /^enviados-.*\.csv$/.test(x))) for (const l of csv(path.join(pastaEmails, f))) emails.add(sem(l.clinica));
  const jaPorEmail = (nome) => { const n = sem(nome); return [...emails].some((e) => e && (n === e || n.includes(e) || e.includes(n))); };

  const cidades = [["Chapecó", "chapeco"], ["Grande Florianópolis", "grande-florianopolis"], ["Joinville", "joinville"]];
  const NOTA_MINIMA = 4.5; // perfil: bem avaliada
  const motivos = { nota_baixa: 0, fixo_ou_invalido: 0, ja_abordado_zap: 0, ja_abordado_email: 0, repetido: 0 };
  const escolhidos = [];
  const vistos = new Set();
  for (const [ordemCidade, [cidade, pasta]] of cidades.entries()) {
    const lista = [];
    for (const l of csv(path.join(LEADS, pasta, "harmonizacao-todas.csv"))) {
      const fone = celular(l.Telefone);
      if (!fone) { motivos.fixo_ou_invalido++; continue; }
      if (ja.has(fone)) { motivos.ja_abordado_zap++; continue; }
      if (jaPorEmail(l.Nome)) { motivos.ja_abordado_email++; continue; }
      if (vistos.has(fone)) { motivos.repetido++; continue; }
      const notaNum = Number(String(l.Nota).replace(",", ".")) || 0;
      if (notaNum < NOTA_MINIMA) { motivos.nota_baixa++; continue; }
      vistos.add(fone);
      lista.push({ ordemCidade, cidade, nome: l.Nome.replace(/\s*\/\s*[^/]*-SC\s*$/i, "").trim(), fone, situacao: l.Situacao || "", nota: Number(String(l.Nota).replace(",", ".")) || 0, aval: Number(l.Avaliacoes) || 0 });
    }
    escolhidos.push(...lista);
  }
  // Primeiro quem está sem site ou só em rede social (nas 3 cidades, na ordem Chapecó, Grande Florianópolis, Joinville).
  escolhidos.sort((a, b) => PRIORIDADE(a.situacao) - PRIORIDADE(b.situacao) || a.ordemCidade - b.ordemCidade || b.nota - a.nota || b.aval - a.aval);

  const horarios = [];
  for (let t = PRIMEIRO; t <= FIM; t += PASSO) horarios.push(t);
  const plano = horarios.slice(0, escolhidos.length).map((t, i) => ({ ...escolhidos[i], t, template: t < new Date("2026-12-03T12:00:00-03:00").getTime() ? "inicio_bom_dia" : "inicio_boa_tarde" }));
  const hora = (t) => new Date(t).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  console.log("Elegíveis:", escolhidos.length, "| horários disponíveis:", horarios.length, "| a agendar:", plano.length);
  console.log("Descartados:", JSON.stringify(motivos));
  const porCidade = {}; for (const p of plano) porCidade[p.cidade] = (porCidade[p.cidade] || 0) + 1;
  console.log("Por cidade:", JSON.stringify(porCidade), "| primeiro:", hora(plano[0].t), "| último:", hora(plano.at(-1).t));
  for (const p of plano) console.log(hora(p.t), p.template.replace("inicio_", ""), p.cidade.padEnd(21), p.fone, p.nota, p.situacao.padEnd(18), p.nome);

  if (process.argv[2] !== "aplicar") return process.exit(0);
  const db = require("../db");
  const antes = Date.now();
  // Horário já passado sai logo (a fila manda tudo o que está vencido); a grade dos demais não muda.
  const itens = plano.map((p) => ({ phone: p.fone, name: p.nome, template: p.template, language: "pt_BR", bodyPreview: null, agendadoPara: Math.max(p.t, antes) }));
  console.log("agendados:", await db.broadcastAgendarLote(N3150, itens, FLUXO));
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
