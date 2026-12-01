// Registra o (47) 3150-0090 na API do WhatsApp. RODE VOCÊ MESMO no terminal: o PIN de 6 dígitos é uma senha,
// não aparece na tela e não é gravado em lugar nenhum. Guarde-o: a Meta pede de novo se o número for registrado outra vez.
// Registrar não envia mensagem. Uso: node --env-file=.env nexus-anuncios/registrar-numero-novo.js
const readline = require("readline");

const NUMERO = "1519956041191918";

function perguntarOculto(texto) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  process.stdout.write(texto);
  rl._writeToOutput = () => {};
  return new Promise((ok) => rl.question("", (r) => { rl.close(); process.stdout.write("\n"); ok(r.trim()); }));
}

(async () => {
  const pin = await perguntarOculto("Crie um PIN de 6 números e tecle Enter: ");
  if (!/^\d{6}$/.test(pin)) throw new Error("o PIN precisa ter exatamente 6 números");
  if (pin !== (await perguntarOculto("Repita o PIN: "))) throw new Error("os dois PINs são diferentes");
  const r = await fetch(`https://graph.facebook.com/v21.0/${NUMERO}/register`, {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.NEXUS_ADS_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", pin }),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.error_user_msg || j.error.message);
  console.log("Número registrado.");
})().catch((e) => { console.error("Não registrou:", e.message); process.exitCode = 1; });
