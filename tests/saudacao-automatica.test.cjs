// node --test tests/saudacao-automatica.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { ehSaudacaoAutomatica } = require("../saudacao-automatica");

test("saudações automáticas de clínicas reais são reconhecidas", () => {
  assert.equal(ehSaudacaoAutomatica("Bem vinda a\n*Clínica de Biomedicina Estética TaiMatte!*\nFicamos muito felizes com seu contato e será um prazer ter você conosco 😍. *Assim que possível retornaremos sua mensagem.*\n\n*Nosso horário de atendimento é de*\n*terça-feira a sexta-feira das 08:30h às 19h*"), true);
  assert.equal(ehSaudacaoAutomatica("Oiiii! Que bom ter você por aqui! Seja bem-vindo(a) à Clínica Emanuelly Dal Piva. Aqui é a Marina, me conte como posso te ajudar hoje que já te respondo."), true);
  assert.equal(ehSaudacaoAutomatica("Olá! Obrigado por entrar em contato. No momento estamos fora do horário de atendimento. Retornaremos amanhã a partir das 8h."), true);
});

test("resposta de pessoa não é tratada como automática", () => {
  for (const t of ["Bom dia Felipe, tudo bem e você?", "Oi, tudo bem?", "Quem é?", "Pode falar", "Não tenho interesse, obrigada", "Bem vindo! rs", "Sim, pode me explicar melhor como funciona o trabalho de vocês?"]) {
    assert.equal(ehSaudacaoAutomatica(t), false, t);
  }
  assert.equal(ehSaudacaoAutomatica(""), false);
  assert.equal(ehSaudacaoAutomatica(null), false);
});
