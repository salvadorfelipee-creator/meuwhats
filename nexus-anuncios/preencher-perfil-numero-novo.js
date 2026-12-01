// 01/12/2026: preenche o perfil comercial do (47) 3150-0090 (foto, descrição, categoria e links).
// O campo "about" é recusado pela Meta ("unknown error") enquanto o número está sem registro.
// Uso: node --env-file=.env nexus-anuncios/preencher-perfil-numero-novo.js <foto.png>
const fs = require("fs");

const NUMERO = "1519956041191918", APP = "1046810638003047", B = "https://graph.facebook.com/v21.0/";
const TOKEN = process.env.NEXUS_ADS_TOKEN;

async function api(caminho, opcoes = {}) {
  const r = await fetch(B + caminho, { ...opcoes, headers: { Authorization: "Bearer " + TOKEN, ...opcoes.headers } });
  const j = await r.json();
  if (j.error) throw new Error(`${caminho.split("?")[0]}: ${j.error.message} ${j.error.error_user_msg || ""}`);
  return j;
}
const perfil = (campos) =>
  api(NUMERO + "/whatsapp_business_profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...campos }),
  });

(async () => {
  console.log("textos", JSON.stringify(await perfil({
    description: "Nexus: gerenciamento de leads e ranqueamento no Google para clínicas de odontologia e estética.",
    vertical: "PROF_SERVICES",
    websites: ["https://nexussite-br.vercel.app/", "https://www.instagram.com/nexusssites/"],
  })));

  const foto = fs.readFileSync(process.argv[2]);
  const sessao = await api(`${APP}/uploads?file_length=${foto.length}&file_type=image/png`, { method: "POST" });
  const envio = await api(sessao.id, { method: "POST", headers: { Authorization: "OAuth " + TOKEN, file_offset: "0" }, body: foto });
  console.log("foto", JSON.stringify(await perfil({ profile_picture_handle: envio.h })));
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
