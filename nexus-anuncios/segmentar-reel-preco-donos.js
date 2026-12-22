// 22/12/2026: afina o público das 2 campanhas do Reel (conjuntos PAUSADOS) para donas de clínica de odonto/estética.
// Regra: (profissão/formação/setor da saúde-estética OU admin de Página de Saúde e Beleza) E (cargo de dono/sócio OU dono de pequena empresa OU admin de página comercial).
// Grande Floripa, mulheres 25-65+: ~3,4 a 4 mil pessoas. Uso: node --env-file=.env nexus-anuncios/segmentar-reel-preco-donos.js
const ids = require("./reel-preco-v2-ids.json");
const I = (a) => a.map((id) => ({ id }));
const AREA = { work_positions: I(["168991743113816", "176835319023033", "428147460629365"]), education_majors: I(["1598512447053454", "102052789875593", "106103479421761", "255204301335523"]), industries: I(["6012903159383"]), behaviors: I(["6020568271383"]) };
const DONO = { behaviors: I(["6002714898572", "6020530281783"]), work_positions: I(["151785081542575", "144066855611031", "141020069296055", "143595762334879", "108611555829523"]) };
const targeting = {
  geo_locations: { cities: [{ key: "262256" }, { key: "253249" }, { key: "269712" }], location_types: ["home"] },
  age_min: 25, age_max: 65, genders: [2], locales: [16], publisher_platforms: ["facebook", "instagram"],
  targeting_automation: { advantage_audience: 0 }, flexible_spec: [AREA, DONO],
};
(async () => {
  for (const k of ["whatsapp", "site"]) {
    const r = await (await fetch("https://graph.facebook.com/v21.0/" + ids[k].conjunto, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Bearer " + process.env.NEXUS_ADS_TOKEN }, body: new URLSearchParams({ targeting: JSON.stringify(targeting) }) })).json();
    console.log(k, JSON.stringify(r));
    const c = await (await fetch(`https://graph.facebook.com/v21.0/${ids[k].conjunto}?fields=status,targeting&access_token=${process.env.NEXUS_ADS_TOKEN}`)).json();
    console.log(" status", c.status, "grupos", c.targeting?.flexible_spec?.length, "adv+", JSON.stringify(c.targeting?.targeting_automation));
  }
})();
