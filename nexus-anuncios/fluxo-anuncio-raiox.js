// Só no fluxo do anúncio (id 12): abre e chama citando o Raio-X gratuito (30/11/2026). O disparo (id 11) não muda.
// Uso: node --env-file=.env nexus-anuncios/fluxo-anuncio-raiox.js
const { createClient } = require("@libsql/client");
const db = require("../db");

const FLUXO = 12;
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const TROCAS = [
  ["Que bom falar com você!", "Que bom que você quer o *Raio-X gratuito*! 😊 Prometo não tomar muito do seu tempo.\n\nSomos a *Nexus*. Cuidamos do *gerenciamento de leads* e do *ranqueamento no Google*: cada contato acompanhado até o agendamento, e um site indexado para a sua clínica ser encontrada.\n\nAjudamos clínicas de odontologia e estética a organizar os contatos, reter pacientes e aumentar o LTV (quanto cada paciente gera ao longo do tempo)."],
  ["Escolhemos algumas clínicas", "Seu *Raio-X é gratuito*: uma reunião de 20 a 30 minutos com um de nossos especialistas, só sobre a sua clínica.\n\nNela você identifica gargalos que podem estar fazendo sua clínica:\n• perder clientes no WhatsApp\n• agendar e o cliente não comparecer\n• fazer um procedimento e não fechar um protocolo\n• não ter tráfego orgânico no Google\n• não ser indicada pelas IAs quando alguém procura sua área\n• pagar tráfego com pouca conversão e público desqualificado\nE outros pontos que podemos identificar!\n\nVamos agendar o seu? No mínimo, você sai com ideias para melhorar seu atendimento já nesta reta final de 2026."],
];

(async () => {
  const nos = await db.fluxoNosDoFluxo(FLUXO);
  for (const [comeco, texto] of TROCAS) {
    const no = nos.find((n) => String(n.texto || "").startsWith(comeco));
    if (!no) throw new Error("Não achei o nó que começa com: " + comeco);
    if (texto.length > 1024) throw new Error("Texto passa de 1024");
    await sql.execute({ sql: "UPDATE fluxo_nos SET texto = ? WHERE id = ? AND fluxo_id = ?", args: [texto, Number(no.id), FLUXO] });
    console.log("trocado nó", Number(no.id), "|", texto.length, "caracteres");
  }
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
