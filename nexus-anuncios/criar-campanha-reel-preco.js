// 22/12/2026: campanha com o Reel "Chega de paciente que só pergunta o preço" (@nexusssites, DhQkeeEO54O) como anúncio.
// Tudo nasce PAUSED (só ativar quando o usuário escrever "pode publicar"). Idempotente: IDs em reel-preco-ids.json.
// Uso: node --env-file=.env nexus-anuncios/criar-campanha-reel-preco.js <caminho do reel.mp4>
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const T = process.env.NEXUS_ADS_TOKEN, ACT = "act_945463391448600", PAGE = "1512388375281177", IG = "17841439718181335", WHATS = "554731804984";
const B = "https://graph.facebook.com/v21.0/";
const REF = "120251319712720006"; // conjunto do Raio-X: público de clínicas de odonto/estética em SC
const arq = process.argv[2];
const idsFile = path.join(__dirname, "reel-preco-ids.json");
const ids = fs.existsSync(idsFile) ? JSON.parse(fs.readFileSync(idsFile, "utf8")) : {};
const salvar = () => fs.writeFileSync(idsFile, JSON.stringify(ids, null, 2));

async function graph(p, body, multipart) {
  let r;
  if (multipart) r = await (await fetch(B + p, { method: "POST", body: multipart })).json();
  else if (body) r = await (await fetch(B + p, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(Object.fromEntries(Object.entries({ ...body, access_token: T }).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))) })).json();
  else r = await (await fetch(B + p + (p.includes("?") ? "&" : "?") + "access_token=" + T)).json();
  if (r.error) throw new Error(`${p.split("?")[0]}: ${r.error.message}${r.error.error_user_msg ? " | " + r.error.error_user_msg : ""}`);
  return r;
}

(async () => {
  if (!arq || !fs.existsSync(arq)) throw new Error("passe o caminho do mp4 do Reel");
  if (!ids.campanha) {
    ids.campanha = (await graph(`${ACT}/campaigns`, { name: "NEXUS | Reel preço | WhatsApp | dez26", objective: "OUTCOME_ENGAGEMENT", special_ad_categories: [], status: "PAUSED", buying_type: "AUCTION", is_adset_budget_sharing_enabled: false })).id; salvar();
    console.log("campanha", ids.campanha);
  }
  if (!ids.conjunto) {
    const ref = await graph(`${REF}?fields=targeting`);
    ids.conjunto = (await graph(`${ACT}/adsets`, {
      name: "SC | Reel preço | clínicas odonto/estética | R$30/dia", campaign_id: ids.campanha, status: "PAUSED", daily_budget: "3000",
      billing_event: "IMPRESSIONS", optimization_goal: "CONVERSATIONS", destination_type: "WHATSAPP", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      promoted_object: { page_id: PAGE, whatsapp_phone_number: WHATS }, targeting: ref.targeting,
      regional_regulation_identities: { universal_beneficiary: "599219759208171", universal_payer: "599219759208171" },
      start_time: new Date(Date.now() + 3600e3).toISOString(), end_time: "2026-12-29T23:59:00-0300",
    })).id; salvar();
    console.log("conjunto", ids.conjunto);
  }
  if (!ids.video) {
    const fd = new FormData();
    fd.append("access_token", T); fd.append("title", "Reel preço");
    fd.append("source", new Blob([fs.readFileSync(arq)], { type: "video/mp4" }), "reel-preco.mp4");
    ids.video = (await graph(`${ACT}/advideos`, null, fd)).id; salvar();
  }
  for (let i = 0; i < 60; i++) {
    const st = (await graph(`${ids.video}?fields=status`)).status?.video_status;
    if (st === "ready") break;
    if (st === "error") throw new Error("vídeo com erro de processamento");
    await new Promise((x) => setTimeout(x, 5000));
  }
  if (!ids.thumb) {
    const out = path.join(path.dirname(arq), "thumb.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "1", "-i", arq, "-frames:v", "1", out]);
    const fd = new FormData();
    fd.append("access_token", T); fd.append("filename", new Blob([fs.readFileSync(out)], { type: "image/png" }), "thumb.png");
    ids.thumb = Object.values((await graph(`${ACT}/adimages`, null, fd)).images)[0].hash; salvar();
  }
  if (!ids.anuncio) {
    const link = `https://api.whatsapp.com/send?phone=${WHATS}`;
    const spec = { page_id: PAGE, instagram_user_id: IG, video_data: { video_id: ids.video, image_hash: ids.thumb,
      message: "Chega de paciente que só pergunta o preço. O digital pode ser o melhor vendedor da sua clínica. Chama a gente no WhatsApp.",
      title: "Paciente que só pergunta o preço?", link_description: "Fale com a Nexus",
      call_to_action: { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP", link } } } };
    let cr;
    try { cr = await graph(`${ACT}/adcreatives`, { name: "Reel preço", object_story_spec: spec }); }
    catch (e) { if (/instagram/i.test(e.message)) { delete spec.instagram_user_id; cr = await graph(`${ACT}/adcreatives`, { name: "Reel preço", object_story_spec: spec }); } else throw e; }
    ids.anuncio = (await graph(`${ACT}/ads`, { name: "Reel preço | Chega de paciente que só pergunta o preço", adset_id: ids.conjunto, creative: { creative_id: cr.id }, status: "PAUSED" })).id; salvar();
  }
  const a = await graph(`${ids.anuncio}?fields=name,status,effective_status,preview_shareable_link`);
  console.log(JSON.stringify(a));
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
