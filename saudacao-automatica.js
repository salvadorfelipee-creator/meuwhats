// Mensagem de boas-vindas/ausência que o WhatsApp Business da clínica manda sozinho quando recebe o nosso modelo.
// Não é resposta de pessoa: não pode disparar o nosso fluxo. Regra conservadora (mensagem longa E com sinal de texto
// pronto), para uma resposta curta de pessoa ("oi, tudo bem?") nunca ser confundida com automática.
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

function ehSaudacaoAutomatica(texto) {
  const t = semAcento(texto).replace(/\s+/g, " ").trim();
  return t.length >= TAMANHO_MINIMO && SINAIS.some((r) => r.test(t));
}

module.exports = { ehSaudacaoAutomatica };
