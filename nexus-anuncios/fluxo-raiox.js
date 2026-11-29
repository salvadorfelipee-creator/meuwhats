// Fluxos novos da Nexus (29/11/2026): "Anúncio Raio-X" (vira o padrão do número), "50 mensagens" e "Guia".
// Os fluxos antigos ficam no banco, inativos. Quem estava preso neles é solto (estado anterior salvo fora do repo).
// Agendamento é manual, pela equipe. Uso: node --env-file=.env nexus-anuncios/fluxo-raiox.js
const fs = require("fs");
const path = require("path");
const os = require("os");
const { createClient } = require("@libsql/client");
const db = require("../db");

const N = "1512976205221650";
const NOME = "Nexus - Raio-X do anúncio";
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const SITE = "https://nexussite-br.vercel.app";

(async () => {
  const existentes = await db.fluxoDinamicoListar(N);
  if (existentes.some((f) => f.nome === NOME)) throw new Error("Os fluxos novos já existem; nada foi alterado.");

  const novoFluxo = (nome) => db.fluxoDinamicoCriar(N, nome);
  const msg = (fluxoId, texto, extra = {}) => db.fluxoNoCriar({ fluxoId, tipo: "mensagem", texto, ...extra });
  const acao = (fluxoId, acaoTipo, acaoValor, proximoNoId) => db.fluxoNoCriar({ fluxoId, tipo: "acao", acaoTipo, acaoValor: String(acaoValor), proximoNoId });
  const comBotoes = async (fluxoId, texto, prefixo, botoes, proximoNoId) => {
    // Quem escreve em vez de tocar o botão vai para atendimento humano.
    const noId = await msg(fluxoId, texto, { acaoTipo: "chamar_humano" });
    for (const [i, titulo] of botoes.entries()) {
      if (titulo.length > 20) throw new Error(`Botão longo demais: ${titulo}`);
      await db.fluxoOpcaoAdicionar({ noId, botaoId: `${prefixo}_${i}`, botaoTitulo: titulo, proximoNoId });
    }
    return noId;
  };

  const tagId = await db.tagEncontrarOuCriar(N, "Anúncio Raio-X", "#EA580C");

  // ── Raio-X (montado de trás para frente) ──
  const rx = await novoFluxo(NOME);
  const fim = await msg(rx, "Anotado ✅ Alguém da equipe já vai te mandar dois horários.\n\nSe puder, separe os números dos últimos 30 dias: quantas pessoas chamaram, quantas agendaram, quantas vieram e quanto foi gasto em anúncio. Não envie dados de pacientes.", { acaoTipo: "chamar_humano", acaoValor: "Recebido! Alguém da equipe já te responde por aqui. 🙏" });
  const atender = await acao(rx, "pipeline", "em_atendimento", fim);
  const periodo = await comBotoes(rx, "Pronto! Qual período é melhor para a sua conversa do Raio-X?", "rx_per", ["Manhã", "Tarde", "Noite"], atender);
  const lead = await acao(rx, "pipeline", "novo_lead", periodo);
  const marcar = await acao(rx, "tag", tagId, lead);
  const investe = await comBotoes(rx, "Vocês investem em anúncio hoje?", "rx_inv", ["Sim", "Já investi", "Ainda não"], marcar);
  const pesa = await comBotoes(rx, "O que mais pesa hoje?", "rx_dor", ["Agenda com buraco", "Orçamento parado", "Anúncio sem venda"], investe);
  const papel = await comBotoes(rx, "Obrigado! Qual é o seu papel na clínica?", "rx_pap", ["Dono ou sócio", "Gestão ou recepção", "Outro"], pesa);
  const inicio = await msg(rx, "Oi! 👋 Aqui é a Nexus. O *Raio-X* da sua clínica é gratuito.\n\n*Como funciona:*\n1. Você responde 4 perguntas rápidas aqui.\n2. Nossa equipe te manda dois horários.\n3. É uma conversa de 30 minutos, só sobre a sua clínica.\n4. Olhamos juntos onde o paciente some: anúncio, resposta, agendamento e comparecimento.\n\nPara começar, qual é o seu nome e o nome da clínica?", { proximoNoId: papel });
  await db.fluxoDinamicoDefinirNoInicial(rx, inicio);

  // ── 50 mensagens ──
  const m50 = await novoFluxo("Nexus - 50 mensagens");
  const nao50 = await msg(m50, "Combinado! Se precisar, é só chamar.");
  const ini50 = await msg(m50, `Oi! Aqui estão as 50 mensagens: ${SITE}/raio-x/mensagens-completas-7kq2mx/\n\nCopie, troque o que está entre colchetes e envie. Quer também um Raio-X gratuito da clínica?`, { acaoTipo: "chamar_humano" });
  await db.fluxoOpcaoAdicionar({ noId: ini50, botaoId: "m50_sim", botaoTitulo: "Quero o Raio-X", proximoNoId: inicio });
  await db.fluxoOpcaoAdicionar({ noId: ini50, botaoId: "m50_nao", botaoTitulo: "Agora não", proximoNoId: nao50 });
  await db.fluxoDinamicoDefinirNoInicial(m50, ini50);

  // ── Guia (links no texto: o fluxo do painel não envia botão de link) ──
  const guia = await novoFluxo("Nexus - Guia");
  const naoG = await msg(guia, "Combinado! Se precisar, é só chamar.");
  const iniG = await msg(guia, `📘 Seu Guia da clínica está pronto: 8 materiais para usar hoje.\n\nLer online: ${SITE}/guia/\nBaixar o PDF: ${SITE}/presentes/guia-nexus-clinica.pdf\n\nQuer também um Raio-X gratuito da clínica?`, { acaoTipo: "chamar_humano" });
  await db.fluxoOpcaoAdicionar({ noId: iniG, botaoId: "guia_sim", botaoTitulo: "Quero o Raio-X", proximoNoId: inicio });
  await db.fluxoOpcaoAdicionar({ noId: iniG, botaoId: "guia_nao", botaoTitulo: "Agora não", proximoNoId: naoG });
  await db.fluxoDinamicoDefinirNoInicial(guia, iniG);

  const gatilho = (valor, fluxoId) => db.fluxoGatilhoCriar({ businessId: N, tipo: "palavra_chave", valor, fluxoId });
  for (const base of ["quero o raio-x", "quero o raio x"]) for (const fim of ["", "!", "."]) await gatilho(base + fim, rx);
  await gatilho("quero as 50 mensagens", m50);
  for (const v of ["quero o guia", "guia"]) await gatilho(v, guia);

  await db.fluxoDinamicoAtivar(rx, N); // passa a ser o padrão; desativa o fluxo antigo

  // Solta quem ficou apontando para fluxo antigo (o bloqueio por "parar" não é tocado).
  const antigos = (await sql.execute({
    sql: `SELECT phone, fluxo_passo FROM conversations WHERE business_number_id = ? AND (fluxo_passo LIKE 'fluxo_dinamico_%' OR fluxo_passo LIKE 'aguardando_fluxo_%')`,
    args: [N],
  })).rows;
  const copia = path.join(os.homedir(), "Documents", "backup-nexus-passos-2026-11-29.json");
  fs.writeFileSync(copia, JSON.stringify(antigos.map((r) => ({ phone: r.phone, fluxo_passo: r.fluxo_passo })), null, 2), { flag: "wx" });
  for (const r of antigos) await db.setFluxoPasso(r.phone, N, null);

  console.log(JSON.stringify({ raioX: rx, mensagens50: m50, guia, tagId, soltos: antigos.length, copia }));
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
