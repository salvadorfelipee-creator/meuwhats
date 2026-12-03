// Raio-X da clínica (https://nexussite-br.vercel.app/raio-x/): a página envia as respostas quando a pessoa toca no
// botão do WhatsApp; ao chegar a mensagem com o código, o painel grava uma nota amarela na conversa que só a equipe vê.
// (47) 3150-0090, que o site abre, e o 3180-4984, para quem ainda chega por link antigo.
const NUMEROS_NEXUS = ["1519956041191918", "1512976205221650"];
const ORIGEM = "https://nexussite-br.vercel.app";
const REGEX_CODIGO = /\bRX-[A-Z2-9]{6}\b/i;
// fluxo_passo de quem veio do formulário: sem menu da campanha nem lembrete, mesmo se voltar a escrever depois de 24 h.
const PASSO = "raiox_atendimento";
const ETIQUETA = "Raio-X";
// Botão da página para quem prefere fazer junto com um especialista: chega sem código.
const REGEX_ESPECIALISTA = /fazendo o raio-?x no site e prefiro fazer com um especialista/i;
const RESPOSTA_ESPECIALISTA = "Oi! 👋 Vamos fazer o Raio-X juntos, numa chamada gratuita um a um. Qual o seu nome, o nome da clínica e o melhor período para você?";

/**
 * Única mensagem automática para quem veio do formulário com código (texto livre, dentro da janela de 24 h: sem custo
 * de template). Curiosidade + ganho + pergunta fácil de responder. Com as respostas em mãos, cita a área de menor nota.
 */
function saudacao(nome, dados) {
  const primeiro = String(nome || "").trim().split(/\s+/)[0];
  const chamado = /^\p{L}{2,20}$/u.test(primeiro) ? `, ${primeiro}` : "";
  const fraca = [...(dados?.areas || [])].sort((x, y) => x[1] - y[1])[0];
  const achado = fraca?.[0] ? `: *${fraca[0]}*, a menor nota do seu resultado (${fraca[1]}/100)` : "";
  return `Oi${chamado}! 👋 Recebi o seu Raio-X e já vi onde sua clínica mais perde pacientes${achado}.

Na chamada de vídeo gratuita de 20 a 30 minutos eu te mostro como corrigir isso, olhando só a sua clínica.

Qual período eu reservo para você: manhã, tarde ou noite?`;
}

const texto = (v, max = 80) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const nota100 = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

// A rota é pública: limite próprio (não divide cota com o chat do site) e um teto geral por hora, porque o IP do
// cabeçalho pode ser falsificado e cada envio aceito é uma escrita no Turso.
const CORPO_MAX = 6000;
const envios = new Map();
let hora = { inicio: 0, total: 0 };
function permitir(ip, agora = Date.now()) {
  if (agora - hora.inicio >= 3600_000) { hora = { inicio: agora, total: 0 }; envios.clear(); }
  const recentes = (envios.get(ip) || []).filter((t) => agora - t < 60_000);
  if (recentes.length >= 5 || hora.total >= 100) return false;
  envios.set(ip, [...recentes, agora]);
  hora.total++;
  return true;
}

/** Lê o corpo contando os bytes de verdade (content-length pode vir vazio). Passou do limite, descarta e devolve {}. */
function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;
    req.on("data", (parte) => {
      tamanho += parte.length;
      if (tamanho <= CORPO_MAX) partes.push(parte);
    });
    req.on("end", () => {
      if (tamanho > CORPO_MAX) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(partes).toString("utf8"))); } catch { resolve({}); }
    });
    req.on("error", reject);
  });
}

/** Devolve só os campos esperados, já limpos; null se o envio não for um Raio-X válido. */
function limpar(corpo) {
  const codigo = String(corpo?.codigo || "").toUpperCase();
  const areas = Array.isArray(corpo?.areas) ? corpo.areas.slice(0, 10) : [];
  if (!/^RX-[A-Z2-9]{6}$/.test(codigo) || !areas.length) return null;
  return {
    codigo,
    nome: texto(corpo.nome, 60),
    clinica: texto(corpo.clinica, 100),
    perfil: (Array.isArray(corpo.perfil) ? corpo.perfil.slice(0, 8) : []).map((p) => [texto(p?.[0], 40), texto(p?.[1], 40)]),
    dores: (Array.isArray(corpo.dores) ? corpo.dores.slice(0, 5) : []).map((d) => texto(d, 40)),
    areas: areas.map((a) => [texto(a?.[0], 40), nota100(a?.[1])]),
    geral: nota100(corpo.geral),
  };
}

function formatarNota(r) {
  const marca = (v) => (v < 50 ? "🔴" : v < 75 ? "🟡" : "🟢");
  const fracas = [...r.areas].sort((a, b) => a[1] - b[1]).slice(0, 3).map((a) => a[0]);
  return [
    `📋 RAIO-X · só você vê · ${r.codigo}`,
    "",
    r.nome && `Nome: ${r.nome}`,
    r.clinica && `Clínica: ${r.clinica}`,
    ...r.perfil.filter((p) => p[0] && p[1]).map((p) => `${p[0]}: ${p[1]}`),
    r.dores.length > 0 && `Incomoda: ${r.dores.join(", ")}`,
    "",
    `Nota geral: ${r.geral}/100`,
    ...r.areas.map((a) => `${marca(a[1])} ${a[0]}: ${a[1]}`),
    "",
    `Atacar primeiro: ${fracas.join(", ")}`,
    "Prometido: chamada de vídeo gratuita de 20 a 30 minutos.",
  ].filter((l) => l !== false && l !== undefined && l !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}

/**
 * Chamado para cada texto recebido. Devolve true se a mensagem é de um Raio-X (o chamador não deve disparar robô):
 * com código (formulário respondido) ou o pedido de fazer junto com um especialista (sem código).
 * A nota entra 1 ms antes da mensagem do cliente, para a conversa continuar contando como "aguardando resposta".
 */
async function tratarMensagem(db, { de, businessNumberId, corpo, quando, enviar }) {
  if (!NUMEROS_NEXUS.includes(businessNumberId)) return false;
  const codigo = String(corpo || "").match(REGEX_CODIGO)?.[0].toUpperCase();
  if (!codigo && !REGEX_ESPECIALISTA.test(String(corpo || ""))) return false;
  let dados = null;
  if (codigo) {
    try {
      dados = await db.raioXObter(codigo);
    } catch (err) {
      console.error("Erro ao ler Raio-X:", err.message);
    }
  }
  // A resposta sai antes da pausa: o envio automático respeita a pausa, então não repete se a equipe já assumiu ou se
  // a pessoa reenviar. Falha no envio não pode impedir de calar o robô.
  try {
    await enviar(codigo ? saudacao(dados?.nome, dados) : RESPOSTA_ESPECIALISTA);
  } catch (err) {
    console.error("Erro ao saudar Raio-X:", err.message);
  }
  try {
    // Cala o robô e etiqueta antes da nota: se a nota falhar, a campanha e o convite ainda assim não entram em cima.
    await db.pausarBot(de, businessNumberId, Date.now() + 24 * 3600 * 1000);
    await db.setFluxoPasso(de, businessNumberId, PASSO);
    const tagId = await db.tagEncontrarOuCriar(businessNumberId, ETIQUETA, "#EA580C");
    await db.adicionarTagConversaSeAusente(businessNumberId, de, tagId, "automatico");
    if (codigo) {
      await db.insertMessage({
        phone: de,
        business_number_id: businessNumberId,
        direction: "note",
        type: "nota",
        body: dados ? formatarNota(dados) : `📋 RAIO-X · só você vê · ${codigo}
As respostas não chegaram ao painel. Peça para a pessoa mandar um print do resultado.`,
        created_at: quando - 1,
      });
    }
  } catch (err) {
    console.error("Erro ao anexar Raio-X:", err.message);
  }
  return true;
}

/**
 * Quem já mandou uma mensagem do Raio-X (etiqueta em qualquer número da Nexus) não recebe o convite do fluxo, mesmo que
 * recomece o fluxo depois de vencida a pausa de 24 h.
 */
async function jaPediu(db, phone, businessNumberId) {
  if (!NUMEROS_NEXUS.includes(businessNumberId)) return false;
  for (const numero of NUMEROS_NEXUS) {
    if (await db.tagDaConversaDesde(numero, phone, ETIQUETA)) return true;
  }
  return false;
}

const ETIQUETA_CLIQUE = "Abriu o Raio-X";

/** Só a página do Raio-X é rastreada (o link das 50 mensagens, o presente, segue direto). */
function destinoRastreavel(url) {
  try {
    const u = new URL(url);
    return u.origin === ORIGEM && u.pathname === "/raio-x/";
  } catch {
    return false;
  }
}

/**
 * O WhatsApp não avisa quando alguém toca num botão de link. Por isso o botão abre um link nosso (/r/<token>), que
 * registra o clique e manda a pessoa para a página. Sem dado pessoal no endereço: o token só aponta para a conversa
 * dentro do banco. Se algo falhar, devolve o link original (a pessoa nunca fica sem o botão).
 */
async function linkRastreado(db, { phone, businessNumberId, url, base }) {
  if (!destinoRastreavel(url)) return url;
  try {
    return `${base}/r/${await db.rastreioCriar(phone, businessNumberId, url)}`;
  } catch (err) {
    console.error("Erro ao criar link rastreado:", err.message);
    return url;
  }
}

/** Registra o clique (etiqueta + linha do tempo no primeiro) e devolve para onde redirecionar; null se o link não existe. */
async function registrarClique(db, token) {
  const linha = await db.rastreioClicar(token);
  if (!linha) return null;
  try {
    const tagId = await db.tagEncontrarOuCriar(linha.business_id, ETIQUETA_CLIQUE, "#7C3AED");
    await db.adicionarTagConversaSeAusente(linha.business_id, linha.phone, tagId, "automatico");
    if (linha.primeiro) {
      await db.atividadeRegistrar({ businessId: linha.business_id, phone: linha.phone, tipo: "raiox_clique", descricao: "Abriu a página do Raio-X pelo botão", origem: "automatico" });
    }
  } catch (err) {
    console.error("Erro ao registrar clique do Raio-X:", err.message);
  }
  return linha.destino;
}

module.exports = { NUMEROS_NEXUS, ORIGEM, PASSO, saudacao, permitir, lerCorpo, limpar, formatarNota, tratarMensagem, jaPediu, linkRastreado, registrarClique };
