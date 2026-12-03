// 03/12/2026: para quem respondeu o disparo só com a saudação automática (etiqueta "Resposta automática") a partir de um
// horário e ainda não teve conversa, manda a apresentação curta do Felipe (saudacao-automatica.js), igual o servidor
// passou a fazer sozinho. Só dentro da janela de 24 h (texto livre, sem custo de modelo). Pula quem já tem passo diferente
// de aguardando_fluxo_ ou robô pausado (alguém já conversou).
// Uso: node --env-file=.env nexus-anuncios/apresentar-apos-automatica.js "2026-12-03T12:00:00-03:00" [--enviar]
const { createClient } = require("@libsql/client");
const db = require("../db");
const wa = require("../whatsapp");
const { introducaoAposAutomatica } = require("../saudacao-automatica");

const PASSO = "raiox_atendimento";
const desde = new Date(process.argv[2] || "").getTime();
const enviar = process.argv.includes("--enviar");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (!desde) throw new Error("informe o horário inicial (ISO)");
  const q = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const alvos = (await q.execute(`SELECT c.phone, c.business_number_id b, c.name, c.fluxo_passo
    FROM conversation_tags ct JOIN tags t ON t.id = ct.tag_id
    JOIN conversations c ON c.phone = ct.phone AND c.business_number_id = ct.business_number_id
    WHERE t.nome = 'Resposta automática' AND c.fluxo_passo LIKE 'aguardando_fluxo_%'`)).rows;
  for (const c of alvos) {
    const ult = (await q.execute({ sql: "SELECT MAX(created_at) t FROM messages WHERE phone = ? AND business_number_id = ? AND direction = 'in'", args: [c.phone, c.b] })).rows[0].t;
    if (!ult || ult < desde || Date.now() - ult > 23 * 3600 * 1000) continue;
    if (await db.botEstaPausado(c.phone, c.b)) continue;
    const campos = await db.conversationCamposObter(c.b, c.phone);
    const msgs = introducaoAposAutomatica({ cidade: campos.find((x) => x.nome === "Cidade")?.valor });
    console.log(`\n${c.name} (${c.phone})`);
    msgs.forEach((m) => console.log("  >", m));
    if (!enviar) continue;
    await db.setFluxoPasso(c.phone, c.b, PASSO);
    for (const [i, texto] of msgs.entries()) {
      if (i) await espera(4000 + Math.floor(Math.random() * 5000));
      const r = await wa.sendText(c.b, c.phone, texto);
      const agora = Date.now();
      await db.upsertConversation(c.phone, c.b, null, agora);
      await db.insertMessage({ phone: c.phone, business_number_id: c.b, direction: "out", type: "text", body: texto, wa_message_id: r.messages?.[0]?.id || null, status: "sent", created_at: agora });
    }
    await db.pausarBot(c.phone, c.b, Date.now() + 24 * 3600 * 1000);
    console.log("  ✓ enviado");
    await espera(30000 + Math.floor(Math.random() * 30000));
  }
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
