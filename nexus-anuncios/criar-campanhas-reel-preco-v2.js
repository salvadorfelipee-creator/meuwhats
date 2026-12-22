// 22/12/2026: 2 campanhas com o Reel "só pergunta o preço" (vídeo já enviado em reel-preco-ids.json), tudo PAUSED.
// Público: donas de clínica (mulheres 25-65+), moram em Palhoça, Florianópolis e São José (SC), português. R$ 22,50 cada, até qui 24/12.
// Uso: node --env-file=.env nexus-anuncios/criar-campanhas-reel-preco-v2.js
const fs = require("fs");
const path = require("path");
const T = process.env.NEXUS_ADS_TOKEN, ACT = "act_945463391448600", PAGE = "1512388375281177", IG = "17841439718181335", B = "https://graph.facebook.com/v21.0/";
const v1 = JSON.parse(fs.readFileSync(path.join(__dirname, "reel-preco-ids.json"), "utf8"));
const idsFile = path.join(__dirname, "reel-preco-v2-ids.json");
const ids = fs.existsSync(idsFile) ? JSON.parse(fs.readFileSync(idsFile, "utf8")) : { whatsapp: {}, site: {} };
const salvar = () => fs.writeFileSync(idsFile, JSON.stringify(ids, null, 2));
async function graph(p, body) {
  const r = await (await fetch(B + p, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(Object.fromEntries(Object.entries({ ...body, access_token: T }).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))) })).json();
  if (r.error) throw new Error(`${p}: ${r.error.message}${r.error.error_user_msg ? " | " + r.error.error_user_msg : ""}`);
  return r;
}
const targeting = {
  geo_locations: { cities: [{ key: "262256" }, { key: "253249" }, { key: "269712" }], location_types: ["home"] },
  age_min: 25, age_max: 65, genders: [2], locales: [16],
  publisher_platforms: ["facebook", "instagram"], targeting_automation: { advantage_audience: 0 },
};
const TEXTO = "Chega de paciente que só pergunta o preço. O digital pode ser o melhor vendedor da sua clínica.";
const VARIANTES = {
  whatsapp: {
    nome: "NEXUS | Reel preço | WhatsApp 3150 | 22-24/12", objective: "OUTCOME_ENGAGEMENT",
    adset: { optimization_goal: "CONVERSATIONS", destination_type: "WHATSAPP", promoted_object: { page_id: PAGE, whatsapp_phone_number: "554731500090" } },
    cta: { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP", link: "https://api.whatsapp.com/send?phone=554731500090" } },
    texto: TEXTO + " Chama no WhatsApp e fala com a gente.", titulo: "Paciente que só pergunta o preço?", desc: "Fale com a Nexus",
  },
  site: {
    nome: "NEXUS | Reel preço | Site | 22-24/12", objective: "OUTCOME_TRAFFIC",
    adset: { optimization_goal: "LINK_CLICKS", destination_type: "WEBSITE" },
    cta: { type: "LEARN_MORE", value: { link: "https://nexuscanais.com.br" } },
    texto: TEXTO + " Conheça o site.", titulo: "Paciente que só pergunta o preço?", desc: "nexuscanais.com.br",
  },
};
(async () => {
  for (const [k, v] of Object.entries(VARIANTES)) {
    const o = ids[k];
    if (!o.campanha) { o.campanha = (await graph(`${ACT}/campaigns`, { name: v.nome, objective: v.objective, special_ad_categories: [], status: "PAUSED", buying_type: "AUCTION", is_adset_budget_sharing_enabled: false })).id; salvar(); }
    if (!o.conjunto) {
      o.conjunto = (await graph(`${ACT}/adsets`, {
        name: `${v.nome} | Grande Floripa mulheres 25+`, campaign_id: o.campanha, status: "PAUSED", lifetime_budget: "2250",
        billing_event: "IMPRESSIONS", bid_strategy: "LOWEST_COST_WITHOUT_CAP", targeting, ...v.adset,
        regional_regulation_identities: { universal_beneficiary: "599219759208171", universal_payer: "599219759208171" },
        start_time: new Date(Date.now() + 3600e3).toISOString(), end_time: "2026-12-24T23:59:00-0300",
      })).id; salvar();
    }
    if (!o.anuncio) {
      const spec = { page_id: PAGE, instagram_user_id: IG, video_data: { video_id: v1.video, image_hash: v1.thumb, message: v.texto, title: v.titulo, link_description: v.desc, call_to_action: v.cta } };
      let cr;
      try { cr = await graph(`${ACT}/adcreatives`, { name: v.nome, object_story_spec: spec }); }
      catch (e) { if (/instagram/i.test(e.message)) { delete spec.instagram_user_id; cr = await graph(`${ACT}/adcreatives`, { name: v.nome, object_story_spec: spec }); } else throw e; }
      o.anuncio = (await graph(`${ACT}/ads`, { name: v.nome, adset_id: o.conjunto, creative: { creative_id: cr.id }, status: "PAUSED" })).id; salvar();
    }
    console.log(k, o.campanha, o.conjunto, o.anuncio);
  }
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
