// Fluxo "Nexus - prospecção v2" (30/11/2026): abre quando a clínica responde ao modelo de bom dia/boa tarde
// (contato marcado com aguardando_fluxo_N). Também troca o link escrito por botão nos fluxos 50 mensagens e Guia.
// As chaves do R2 e do WhatsApp vêm do Render, só em memória.
// Uso: node --env-file=.env nexus-anuncios/fluxo-prospeccao-v2.js
const fs = require("fs");
const path = require("path");
const os = require("os");

const N = "1512976205221650";
const NOME = "Nexus - prospecção v2";
const SITE = "https://nexussite-br.vercel.app";
const FOTO = "clientes/nexus-prova-clinica.png"; // cópia coberta (sem nome, logotipo e valores); fora do git

(async () => {
  const r = await fetch("https://api.render.com/v1/services/srv-d8tb3mog4nts73dced1g/env-vars?limit=100", {
    headers: { Authorization: `Bearer ${process.env.RENDER_API_KEY}` },
  });
  if (!r.ok) throw new Error("Render recusou: " + r.status);
  for (const { envVar } of await r.json()) if (envVar.key.startsWith("R2_")) process.env[envVar.key] = envVar.value;

  const db = require("../db");
  const r2 = require("../r2");
  const { createClient } = require("@libsql/client");
  const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

  const fluxos = await db.fluxoDinamicoListar(N);
  if (fluxos.some((f) => f.nome === NOME)) throw new Error("Já existe; nada foi alterado.");

  await r2.enviarVideo(FOTO, fs.readFileSync(path.join(os.homedir(), "Documents", "nexus-prova-anonimizada.png")), "image/png");

  const fluxo = await db.fluxoDinamicoCriar(N, NOME);
  const msg = (texto, extra = {}) => {
    if (texto.length > 1024) throw new Error("Texto passa de 1024 caracteres");
    return db.fluxoNoCriar({ fluxoId: fluxo, tipo: "mensagem", texto, ...extra });
  };
  const acao = (acaoTipo, acaoValor, proximoNoId) => db.fluxoNoCriar({ fluxoId: fluxo, tipo: "acao", acaoTipo, acaoValor: String(acaoValor), proximoNoId });
  const botoes = async (texto, prefixo, opcoes) => {
    const noId = await msg(texto, { acaoTipo: "chamar_humano" });
    for (const [i, [titulo, destino]] of opcoes.entries()) {
      if (titulo.length > 20) throw new Error("Botão longo: " + titulo);
      await db.fluxoOpcaoAdicionar({ noId, botaoId: `${prefixo}_${i}`, botaoTitulo: titulo, proximoNoId: destino });
    }
    return noId;
  };

  const tag = await db.tagEncontrarOuCriar(N, "Prospecção ativa", "#EA580C");
  const anotado = await msg("Anotado! Já te mando dois horários para você escolher.", { acaoTipo: "chamar_humano" });
  const atender = await acao("pipeline", "em_atendimento", anotado);
  const marcar = await acao("tag", tag, atender);
  const periodo = await botoes("Ótimo! ✅ Qual período fica melhor para você?", "pr_per", [["Manhã", marcar], ["Tarde", marcar], ["Noite", marcar]]);
  const depois = await botoes("Se depois quiser descobrir com a gente onde a clínica está perdendo pacientes, toque abaixo.", "pr_dep", [["Quero agendar", periodo]]);
  const presente = await msg("Sem problema! Quero deixar um presente: *50 mensagens prontas* para usar no WhatsApp da clínica, de graça.\n\nÉ só copiar, ajustar e enviar.", {
    acaoTipo: "link", acaoValor: `Ver as 50 mensagens|${SITE}/raio-x/mensagens-completas-7kq2mx/`, proximoNoId: depois,
  });
  const chamada = await botoes(
    "Escolhemos algumas clínicas pontualmente e vimos que podemos ajudar a sua em alguns pontos para alcançar seus objetivos.\n\nEm uma reunião de 20 a 30 minutos com um de nossos especialistas, você identifica gargalos que podem estar fazendo sua clínica:\n• perder clientes no WhatsApp\n• agendar e o cliente não comparecer\n• fazer um procedimento e não fechar um protocolo\n• não ter tráfego orgânico no Google\n• não ser indicada pelas IAs quando alguém procura sua área\n• pagar tráfego com pouca conversão e público desqualificado\nE outros pontos que podemos identificar!\n\nVamos bater um papo? No mínimo, você sai com ideias para melhorar seu atendimento já nesta reta final de 2026.",
    "pr_ch", [["Agendar", periodo], ["No momento não", presente]]
  );
  const foto = await msg("Olha o que uma clínica nos mandou 👇", { acaoTipo: "imagem", acaoValor: FOTO, proximoNoId: chamada });
  const quem = await msg(
    "Que bom falar com você! 😊 Prometo não tomar muito do seu tempo.\n\nSomos a *Nexus*. Cuidamos do *gerenciamento de leads* e do *ranqueamento no Google*: cada contato acompanhado até o agendamento, e um site indexado para a sua clínica ser encontrada.\n\nAjudamos clínicas de odontologia e estética a organizar os contatos, reter pacientes e aumentar o LTV (quanto cada paciente gera ao longo do tempo).",
    { acaoTipo: "seguir", proximoNoId: foto }
  );
  await db.fluxoDinamicoDefinirNoInicial(fluxo, quem);

  // 50 mensagens e Guia: um nó com botão de link na frente; o nó antigo fica só com a pergunta e os botões.
  const comLink = async (nomeFluxo, texto, rotulo, url, pergunta) => {
    const f = fluxos.find((x) => x.nome === nomeFluxo);
    if (!f) throw new Error("Não achei " + nomeFluxo);
    const antigo = Number(f.no_inicial_id);
    const novo = await db.fluxoNoCriar({ fluxoId: Number(f.id), tipo: "mensagem", texto, acaoTipo: "link", acaoValor: `${rotulo}|${url}`, proximoNoId: antigo });
    await sql.execute({ sql: "UPDATE fluxo_nos SET texto = ? WHERE id = ? AND fluxo_id = ?", args: [pergunta, antigo, Number(f.id)] });
    await db.fluxoDinamicoDefinirNoInicial(Number(f.id), novo);
  };
  const PERGUNTA = "Quer também um Raio-X gratuito da clínica?";
  await comLink("Nexus - 50 mensagens", "Oi! Aqui estão as 50 mensagens. Copie, troque o que está entre colchetes e envie.", "Ver as 50 mensagens", `${SITE}/raio-x/mensagens-completas-7kq2mx/`, PERGUNTA);
  await comLink("Nexus - Guia", `📘 Seu Guia da clínica está pronto: 8 materiais para usar hoje.\n\nBaixar o PDF: ${SITE}/presentes/guia-nexus-clinica.pdf`, "Acessar online", `${SITE}/guia/`, PERGUNTA);

  console.log(JSON.stringify({ prospeccao: fluxo, inicio: quem }));
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
