// Respostas de clínicas ao nosso modelo de disparo (ver server.js, passo "aguardando_fluxo_N" nos números da Nexus).
//
// 1) Saudação automática: boas-vindas/ausência que o WhatsApp Business da clínica manda sozinho ao receber o modelo.
//    Não é resposta de pessoa e não pode disparar o nosso fluxo. Regra conservadora (mensagem longa E com sinal de texto
//    pronto), para uma resposta curta de pessoa ("oi, tudo bem?") nunca ser confundida com automática.
// 2) Pergunta de cortesia ("tudo bem?"): recebe a resposta do Felipe com o nome da clínica, e a conversa segue com a equipe.
const TAMANHO_MINIMO = 80;
const SINAIS = [
  /bem[- ]?vind[oa]/,
  /horario de atendimento/,
  /retornaremos|retornamos|responderemos|daremos retorno|entraremos em contato/,
  /assim que possivel/,
  /(mensagem|resposta|atendimento) automatic[ao]/,
  /fora do (nosso )?horario/,
  /agradecemos (o|pelo) (seu )?contato/,
  /felizes com (o )?seu contato/,
];

const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const compactar = (s) => semAcento(s).replace(/\s+/g, " ").trim();

function ehSaudacaoAutomatica(texto) {
  const t = compactar(texto);
  return t.length >= TAMANHO_MINIMO && SINAIS.some((r) => r.test(t));
}

// "Oi, tudo bem?" / "Bom dia, tudo bem e você?": pergunta de cortesia curta, sem interesse nem dúvida junto.
const PERGUNTA_TUDO_BEM = /\b(tudo|td) (bem|bom|certo|joia|tranquilo)\b|\bcomo (vai|voce (esta|vai)|vc (esta|vai)|esta)\b/;
const TAMANHO_MAXIMO_CUMPRIMENTO = 60;

function ehPerguntaTudoBem(texto) {
  const t = compactar(texto);
  return t.length > 0 && t.length <= TAMANHO_MAXIMO_CUMPRIMENTO && PERGUNTA_TUDO_BEM.test(t);
}

// O nome vem do Google Maps ("Dra. X - Clínica Y - Harmonização..."): corta no primeiro separador e, se ainda ficar
// comprido, usa "a sua clínica".
function nomeCurto(clinica) {
  const curto = String(clinica || "").split(/\s+[—–|·•-]\s+|\s*[/|,(]\s*|\s+by\s+/i)[0].trim();
  return curto && curto.length <= 40 ? curto : "a sua clínica";
}

/** Resposta do Felipe quando a clínica pergunta se estamos bem (texto aprovado em 03/12/2026). */
function respostaCumprimento({ clinica, cidade } = {}) {
  const onde = String(cidade || "").trim() ? `de ${String(cidade).trim()}` : "da região";
  return `Tudo ótimo, obrigado! Aqui é o Felipe, da Nexus. Estamos conversando com algumas clínicas ${onde} e achei que ${nomeCurto(clinica)} pode se interessar. Posso te explicar rapidinho?`;
}

/**
 * Depois da saudação automática da clínica, ninguém de lá respondeu ainda: o Felipe se apresenta em mensagens curtas, no
 * jeito dele de escrever (minúsculas, sem textão), e já pergunta quem cuida do marketing para marcar a conversa.
 * Texto pedido em 03/12/2026. Sem nome da clínica: o nome do Google costuma ser de doutor(a), e o artigo erraria.
 */
function introducaoAposAutomatica({ cidade } = {}, agora = new Date()) {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(agora));
  const periodo = h < 12 ? "bom dia" : h < 18 ? "boa tarde" : "boa noite";
  const onde = String(cidade || "").trim() ? `de ${String(cidade).trim()}` : "da região";
  return [
    `Olá, ${periodo}! meu nome é Felipe, sou da Nexus`,
    `estamos conversando com algumas clínicas ${onde}, acredito que nosso trabalho seria bem interessante pra vocês`,
    "quem cuida da parte de marketing aí? queria marcar uma conversa rapidinha de 20 min essa semana",
  ];
}

module.exports = { ehSaudacaoAutomatica, ehPerguntaTudoBem, respostaCumprimento, introducaoAposAutomatica };
