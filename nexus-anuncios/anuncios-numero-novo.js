// 01/12/2026: conjunto do Raio-X apontando para o (47) 3150-0090, com as artes do anterior. Cria tudo PAUSADO.
// Verba = o que sobrou do conjunto anterior, até sexta 04/12 às 15h. Roda uma vez (reaproveita o que já existir).
// Uso: node --env-file=.env nexus-anuncios/anuncios-numero-novo.js
const B = "https://graph.facebook.com/v21.0/";
const ACT = "act_945463391448600"; // dividida com a Felizcred: este script só cria e não altera nada existente
const PAGINA = "1512388375281177", NUMERO = "554731500090", ANTIGO = "554731804984";
const CONJUNTO_ANTIGO = "120251319712720006";
const NOME = "SC | Raio-X | WhatsApp 3150-0090 | até sex 04/12 15h";
let ANUNCIOS; // as artes do conjunto anterior (as 10, a pedido do usuário em 01/12)

async function graph(caminho, corpo) {
  const o = { headers: { Authorization: "Bearer " + process.env.NEXUS_ADS_TOKEN } };
  if (corpo) {
    o.method = "POST";
    o.body = new URLSearchParams(Object.entries(corpo).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  }
  const r = await (await fetch(B + caminho, o)).json();
  if (r.error) throw new Error(`${caminho.split("?")[0]}: ${r.error.message} ${r.error.error_user_msg || ""}`);
  return r;
}

(async () => {
  const velho = await graph(`${CONJUNTO_ANTIGO}?fields=campaign_id,targeting,budget_remaining`);
  ANUNCIOS = (await graph(`${CONJUNTO_ANTIGO}/ads?fields=name&limit=20`)).data.map((a) => a.id);
  const existentes = (await graph(`${velho.campaign_id}/adsets?fields=name&limit=50`)).data;
  let conjunto = existentes.find((a) => a.name === NOME)?.id;
  if (!conjunto) {
    conjunto = (await graph(`${ACT}/adsets`, {
      name: NOME, campaign_id: velho.campaign_id, status: "PAUSED",
      lifetime_budget: velho.budget_remaining, end_time: "2026-12-04T15:00:00-0300",
      billing_event: "IMPRESSIONS", optimization_goal: "CONVERSATIONS", destination_type: "WHATSAPP", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      promoted_object: { page_id: PAGINA, whatsapp_phone_number: NUMERO },
      targeting: velho.targeting,
      regional_regulation_identities: { universal_beneficiary: "599219759208171", universal_payer: "599219759208171" },
    })).id;
  }
  const jaTem = (await graph(`${conjunto}/ads?fields=name&limit=20`)).data.map((a) => a.name);
  for (const id of ANUNCIOS) {
    const ad = await graph(`${id}?fields=name,creative{object_story_spec,asset_feed_spec}`);
    const nome = `${ad.name} | 3150`;
    if (jaTem.includes(nome)) continue;
    const spec = JSON.parse(JSON.stringify(ad.creative.object_story_spec).split(ANTIGO).join(NUMERO));
    // A leitura devolve a miniatura junto do hash; na criação só um dos dois é aceito.
    if (spec.link_data?.image_hash) delete spec.link_data.picture;
    const criativo = { name: nome, object_story_spec: spec };
    const feed = ad.creative.asset_feed_spec;
    if (feed) criativo.asset_feed_spec = { bodies: feed.bodies, titles: feed.titles, optimization_type: feed.optimization_type };
    const c = await graph(`${ACT}/adcreatives`, criativo);
    await graph(`${ACT}/ads`, { name: nome, adset_id: conjunto, creative: { creative_id: c.id }, status: "PAUSED" });
  }
  const s = await graph(`${conjunto}?fields=name,status,lifetime_budget,end_time,promoted_object`);
  console.log(JSON.stringify(s));
  for (const a of (await graph(`${conjunto}/ads?fields=name,status,effective_status,preview_shareable_link,creative{object_story_spec}`)).data) {
    const l = a.creative.object_story_spec.link_data;
    console.log(a.id, a.name, a.status, a.effective_status, l.link, a.preview_shareable_link);
  }
})().catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
