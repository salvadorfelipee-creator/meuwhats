// Instagram @nexusssites no painel: canal "instagram_nexus", com o mesmo motor de fluxo do WhatsApp.
// Token "Login do Instagram" (INSTAGRAM_NEXUS_ACCESS_TOKEN, vale ~60 dias). Sem token, nada é enviado.
// Nada aqui usa token, conta ou texto da FelizCred.

const CANAL = "instagram_nexus";
const CONTA = process.env.INSTAGRAM_NEXUS_ACCOUNT_ID || "17841450714215905";
const USUARIO = "nexusssites";
const HOST = "https://graph.instagram.com/v21.0/";
const REGEX_PALAVRA = /raio[\s-]*x|\bquero\b/i;
const DIA = 24 * 3600 * 1000;

// Lembrete de renovação: a chave vale 60 dias a partir de INSTAGRAM_NEXUS_TOKEN_DATA (AAAA-MM-DD, gravada pela janelinha).
// Avisa nos dias 50, 55, 58 e 59, às 9h de Brasília. Devolve null fora desses momentos.
function lembreteDaChave(data, agora = Date.now()) {
  const brt = new Date(agora - 3 * 3600 * 1000);
  const geradaEm = Date.parse(`${data}T00:00:00Z`);
  if (!geradaEm || brt.getUTCHours() !== 9) return null;
  const dia = Math.floor((brt.getTime() - geradaEm) / DIA);
  if (![50, 55, 58, 59].includes(dia)) return null;
  const vence = new Date(geradaEm + 60 * DIA).toLocaleDateString("pt-BR", { timeZone: "UTC" });
  return {
    dia,
    subject: `Nexus: renovar a chave do Instagram até ${vence}`,
    html: `<p>A chave do Instagram @nexusssites vence em <b>${vence}</b> (faltam ${60 - dia} dias). Depois disso o painel para de receber e responder.</p>
<p><b>Como renovar:</b></p>
<ol>
<li>Abra developers.facebook.com/apps → FELIZCRED → Casos de uso → Instagram → "Configuração da API com login do Instagram" → "Gerar tokens de acesso".</li>
<li>Na linha nexusssites, clique em "Gerar token" e copie.</li>
<li>No computador, abra o arquivo colar-token-instagram.pyw (pasta meuwhatsapp/nexus-anuncios), clique em Colar e em Salvar.</li>
</ol>`,
  };
}

// Tipo de anexo do Instagram -> tipo do painel e extensão se a Meta não disser o formato.
const TIPOS_MIDIA = {
  image: ["image", "jpg"],
  animated_image: ["image", "gif"],
  video: ["video", "mp4"],
  ig_reel: ["video", "mp4"],
  reel: ["video", "mp4"],
  audio: ["audio", "m4a"],
  file: ["document", "pdf"],
  share: ["image", "jpg"],
  ig_post: ["image", "jpg"],
};

module.exports = function criar({ db, montarFluxo, avancar, guardarMidia }) {
  async function api(caminho, corpo) {
    const token = process.env.INSTAGRAM_NEXUS_ACCESS_TOKEN;
    if (!token) throw new Error("INSTAGRAM_NEXUS_ACCESS_TOKEN não configurado");
    const resposta = await fetch(HOST + caminho, {
      method: corpo ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const json = await resposta.json();
    if (json.error) throw new Error(json.error.message);
    return json;
  }

  async function registrar(phone, direction, body, idExterno, quando = Date.now()) {
    await db.upsertConversation(phone, CANAL, null, quando);
    await db.insertMessage({
      phone,
      business_number_id: CANAL,
      direction,
      type: "text",
      body,
      status: direction === "out" ? "sent" : "received",
      wa_message_id: idExterno || null,
      created_at: quando,
    });
  }

  // Foto, vídeo, áudio, arquivo ou post/reel compartilhado: guarda no R2 para aparecer no painel.
  // Se não der para guardar, fica o link (vale alguns dias) para ninguém perder o anexo.
  async function registrarMidias(phone, midias, idExterno, prefixo) {
    const quando = Date.now();
    await db.upsertConversation(phone, CANAL, null, quando);
    for (const [i, a] of midias.entries()) {
      const [tipo, extPadrao] = TIPOS_MIDIA[a.type];
      const id = i === 0 ? idExterno : `${idExterno}_${i}`;
      const legenda = a.payload.title ? `${prefixo}${a.payload.title}` : prefixo.trim() || null;
      const base = { phone, business_number_id: CANAL, direction: "in", status: "received", wa_message_id: id || null, created_at: quando };
      try {
        if (!guardarMidia) throw new Error("sem armazenamento de mídia");
        const salvo = await guardarMidia(id || `${phone}_${quando}_${i}`, a.payload.url, extPadrao);
        await db.insertMessage({ ...base, type: tipo, body: legenda, ...salvo });
      } catch (err) {
        console.error("Instagram Nexus, anexo não guardado:", err.message);
        await db.insertMessage({ ...base, type: "text", body: `${legenda ? legenda + "\n" : ""}[anexo: ${a.type}] ${a.payload.url}` });
      }
    }
  }

  // Até 3 botões (limite do Instagram). Se o botão for recusado, vai em texto: a pessoa não pode ficar sem resposta.
  async function enviar(destino, texto, botoes, cta) {
    const lista = cta
      ? [{ type: "web_url", url: cta.url, title: cta.buttonText.slice(0, 20) }]
      : (botoes || []).slice(0, 3).map((b) => ({ type: "postback", payload: b.id, title: b.title.slice(0, 20) }));
    const rodape = cta ? `\n\n🔗 ${cta.buttonText}: ${cta.url}` : (botoes || []).map((b) => `\n🔘 ${b.title}`).join("");
    const mandar = (message) => api("me/messages", { recipient: destino, message });
    let r;
    try {
      r = await mandar(
        lista.length
          ? { attachment: { type: "template", payload: { template_type: "button", text: texto, buttons: lista } } }
          : { text: texto },
      );
    } catch (err) {
      if (!lista.length) throw err;
      console.error("Instagram Nexus recusou o botão, enviando em texto:", err.message);
      r = await mandar({ text: texto + rodape });
    }
    return { id: r.message_id, destinatario: r.recipient_id, salvo: texto + (rodape ? `\n${rodape}` : "") };
  }

  // Usada pelo motor de fluxo (enviarRespostaAutomatica).
  async function enviarDoFluxo(phone, texto, botoes, cta) {
    const r = await enviar({ id: phone }, texto, botoes, cta);
    await registrar(phone, "out", r.salvo, r.id);
  }

  // Resposta digitada no painel.
  async function responderPeloPainel(phone, texto) {
    const r = await api("me/messages", { recipient: { id: phone }, message: { text: texto } });
    return r.message_id;
  }

  async function nomear(phone) {
    if ((await db.getConversation(phone, CANAL))?.name) return;
    try {
      const p = await api(`${phone}?fields=name,username`);
      const nome = p.username ? `@${p.username}` : p.name;
      if (nome) await db.renomearConversa(phone, CANAL, nome);
    } catch {
      // sem nome: o painel mostra o ID
    }
  }

  async function mensagem(evento) {
    const de = evento.sender?.id;
    const msg = evento.message;
    const postback = evento.postback;
    if (!de || de === CONTA || (!msg && !postback) || msg?.is_echo || msg?.is_deleted) return;
    const idExterno = msg?.mid || postback?.mid;
    if (idExterno && (await db.getMensagemPorWaId(idExterno))) return; // a Meta reenvia o mesmo evento

    const anexo = msg?.attachments?.[0]?.type;
    const mencao = anexo === "story_mention";
    const respostaStory = !!msg?.reply_to?.story;
    const texto = msg?.text || postback?.title || "";
    const corpo = mencao
      ? "[marcou vocês no story]"
      : (respostaStory ? "[resposta ao story] " : "") + (texto || (anexo ? "[anexo recebido]" : "[mensagem sem texto]"));

    // Chegou algo sem texto nem anexo: anota só os nomes dos campos (sem conteúdo) para descobrir o que é.
    if (!texto && !anexo) console.log("Instagram Nexus, evento sem texto:", Object.keys(msg || postback).join(","));

    const antes = await db.getConversation(de, CANAL);
    const ultimas = await db.ultimasMensagens(de, CANAL, 20);
    const midias = mencao ? [] : (msg?.attachments || []).filter((a) => TIPOS_MIDIA[a.type] && a.payload?.url);
    if (midias.length) await registrarMidias(de, midias, idExterno, respostaStory ? "[resposta ao story] " : "");
    else await registrar(de, "in", corpo, idExterno);
    await nomear(de);
    if (await db.botEstaPausado(de, CANAL)) return;

    const fluxoRow = await db.fluxoDinamicoAtivo(CANAL);
    if (!fluxoRow) return;
    const fluxo = await montarFluxo(fluxoRow);
    const passo = antes?.fluxo_passo || "";
    const noId = passo.startsWith("fluxo_dinamico_") ? Number(passo.slice("fluxo_dinamico_".length)) : null;

    // Botão tocado, ou o título dele digitado.
    let botao = postback?.payload || msg?.quick_reply?.payload;
    if (!botao && noId && texto) {
      const opcao = (await db.fluxoOpcoesDoNo(noId)).find((o) => o.botao_titulo.toLowerCase() === texto.trim().toLowerCase());
      botao = opcao?.botao_id;
    }
    if (botao && fluxo.fluxoBotoes[botao]) return fluxo.fluxoBotoes[botao](de, CANAL);

    const saidas = ultimas.filter((m) => m.direction === "out" && m.status !== "failed");
    const ultimaSaida = saidas.length ? Math.max(...saidas.map((m) => Number(m.created_at))) : 0;
    const haPouco = Date.now() - ultimaSaida < 10 * 60 * 1000;

    // Comentou, recebeu a chamada no direct e respondeu: segue para o convite.
    if (passo === "ig_comentario") {
      const convite = await db.fluxoNoObter(fluxoRow.no_inicial_id).then(async (inicio) => {
        const chamada = await db.fluxoNoObter(inicio.proximo_no_id);
        const espera = await db.fluxoNoObter(chamada.proximo_no_id);
        return espera.proximo_no_id;
      });
      return avancar(convite, de, CANAL, fluxoRow.id);
    }

    const comecar =
      (mencao || respostaStory || REGEX_PALAVRA.test(texto) ? !haPouco : false) ||
      (!passo && Date.now() - ultimaSaida > DIA);
    if (comecar) return fluxo.aoIniciar(de, CANAL);

    if (texto && fluxo.capturaTexto[passo]) return fluxo.capturaTexto[passo](de, CANAL);
  }

  // Comentário com a palavra: a Meta só permite UMA mensagem privada até a pessoa responder.
  async function comentario(valor) {
    const autor = valor.from || {};
    if (!valor.id || !autor.id || autor.id === CONTA || autor.username === USUARIO) return; // nossa própria resposta
    if (!REGEX_PALAVRA.test(valor.text || "")) return;
    const marca = `ig_comentario_${valor.id}`;
    if (await db.getMensagemPorWaId(marca)) return;

    const fluxoRow = await db.fluxoDinamicoAtivo(CANAL);
    if (!fluxoRow) return;
    const inicio = await db.fluxoNoObter(fluxoRow.no_inicial_id);
    const chamada = await db.fluxoNoObter(inicio.proximo_no_id);
    const [buttonText, url] = String(chamada.acao_valor || "").split("|");
    const r = await enviar({ comment_id: valor.id }, `${inicio.texto.replaceAll("*", "")}\n\n${chamada.texto.replaceAll("*", "")}`, null, {
      buttonText,
      url,
    });
    const phone = r.destinatario || autor.id;
    await registrar(phone, "in", `[comentou na publicação] ${valor.text}`, marca);
    await registrar(phone, "out", r.salvo, r.id);
    if (autor.username) await db.renomearConversa(phone, CANAL, `@${autor.username}`);
    await db.setFluxoPasso(phone, CANAL, "ig_comentario");
    await api(`${valor.id}/replies`, { message: "Enviei uma mensagem para você!" });
  }

  async function processar(entry) {
    for (const change of entry.changes || []) {
      if (change.field === "comments" || change.field === "live_comments") await comentario(change.value || {});
    }
    for (const evento of entry.messaging || []) await mensagem(evento);
  }

  return { CANAL, CONTA, processar, enviarDoFluxo, responderPeloPainel };
};
module.exports.lembreteDaChave = lembreteDaChave;
