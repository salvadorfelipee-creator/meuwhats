// 30/11/2026: nos fluxos do disparo (11) e do anúncio (12), "Agendar" abre um formulário (nome, clínica, período) e a foto
// passa a ser a imagem original enviada pelo dono. Publica o WhatsApp Flow flows/nexus-agendar.json na WABA da Nexus.
// As chaves do R2 vêm do Render, só em memória. Uso: node --env-file=.env nexus-anuncios/fluxo-agendar-formulario.js <foto.png>
const fs = require("fs");
const path = require("path");
const { createClient } = require("@libsql/client");

const WABA = "2241797536694166";
const FLUXOS = [11, 12];
const FOTO = "clientes/nexus-prova-clinica-original.png";
const INTRO = "Para agendar, preciso saber de 3 coisas apenas 😊";
const FINAL = "Certo! ✅ Agora é só esperar 1 minuto que já te informo o horário disponível no turno escolhido.";

(async () => {
  const foto = process.argv[2];
  if (!foto || !fs.existsSync(foto)) throw new Error("Informe o arquivo da foto.");
  const r = await fetch("https://api.render.com/v1/services/srv-d8tb3mog4nts73dced1g/env-vars?limit=100", { headers: { Authorization: `Bearer ${process.env.RENDER_API_KEY}` } });
  if (!r.ok) throw new Error("Render recusou: " + r.status);
  for (const { envVar } of await r.json()) if (envVar.key.startsWith("R2_")) process.env[envVar.key] = envVar.value;
  const r2 = require("../r2");
  const db = require("../db");
  const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

  const fd = new FormData();
  fd.append("name", "Nexus - Agendar (nome, clínica, período)");
  fd.append("categories", JSON.stringify(["LEAD_GENERATION"]));
  fd.append("flow_json", fs.readFileSync(path.join(__dirname, "..", "flows", "nexus-agendar.json"), "utf8"));
  fd.append("publish", "true");
  const flow = await (await fetch(`https://graph.facebook.com/v21.0/${WABA}/flows`, { method: "POST", headers: { Authorization: `Bearer ${process.env.NEXUS_ADS_TOKEN}` }, body: fd })).json();
  if (flow.error || (flow.validation_errors || []).length) throw new Error("Formulário recusado: " + JSON.stringify(flow.error || flow.validation_errors));

  await r2.enviarVideo(FOTO, fs.readFileSync(foto), "image/png");

  for (const f of FLUXOS) {
    const nos = await db.fluxoNosDoFluxo(f);
    const periodo = nos.find((n) => String(n.texto || "").startsWith("Ótimo! ✅ Qual período"));
    const final = nos.find((n) => String(n.texto || "").startsWith("Anotado!"));
    const imagem = nos.find((n) => n.acao_tipo === "imagem");
    if (!periodo || !final || !imagem) throw new Error("Fluxo " + f + " diferente do esperado.");
    // Depois do período vinha a marcação (tag -> etapa -> mensagem final): é para lá que o formulário segue.
    const destino = (await db.fluxoOpcoesDoNo(periodo.id))[0].proximo_no_id;
    await sql.execute({ sql: "UPDATE fluxo_nos SET tipo = 'formulario', texto = ?, acao_tipo = 'flow', acao_valor = ?, proximo_no_id = ? WHERE id = ? AND fluxo_id = ?", args: [INTRO, String(flow.id), destino, periodo.id, f] });
    await sql.execute({ sql: "UPDATE fluxo_nos SET texto = ? WHERE id = ? AND fluxo_id = ?", args: [FINAL, final.id, f] });
    await sql.execute({ sql: "UPDATE fluxo_nos SET acao_valor = ? WHERE id = ? AND fluxo_id = ?", args: [FOTO, imagem.id, f] });
  }
  console.log("formulário", flow.id, "| fluxos ajustados", FLUXOS.join(", "));
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
