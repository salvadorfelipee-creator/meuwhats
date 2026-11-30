// 30/11/2026: no disparo (11) e no anúncio (12) texto livre não recebe resposta nem pausa o robô (respostas automáticas
// das clínicas geravam "Já te respondo" em dobro e travavam os botões). Libera quem ficou pausado só por isso.
// Uso: node --env-file=.env nexus-anuncios/fluxo-sem-resposta-automatica.js
const { createClient } = require("@libsql/client");
const db = require("../db");

const N = "1512976205221650";
const sql = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

(async () => {
  const r = await sql.execute("UPDATE fluxo_nos SET acao_tipo = NULL WHERE fluxo_id IN (11, 12) AND acao_tipo = 'chamar_humano'");
  // Pausados em que o último envio nosso foi o "Já te respondo" do robô (ninguém da equipe escreveu depois).
  const presos = (await sql.execute({
    sql: `SELECT c.phone, c.name FROM conversations c WHERE c.business_number_id = ? AND c.bot_pausado_ate > ?
          AND (SELECT m.body FROM messages m WHERE m.business_number_id = c.business_number_id AND m.phone = c.phone AND m.direction = 'out'
               ORDER BY m.created_at DESC LIMIT 1) LIKE 'Obrigado! Já te respondo por aqui%'`,
    args: [N, Date.now()],
  })).rows;
  for (const p of presos) await db.pausarBot(p.phone, N, null);
  console.log("nós ajustados", r.rowsAffected, "| liberados:", presos.map((p) => p.name || p.phone).join(", ") || "nenhum");
  process.exit(0);
})().catch((e) => { console.error("ERRO:", e.message); process.exit(1); });
