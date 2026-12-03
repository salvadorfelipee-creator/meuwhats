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

const { ehPerguntaTudoBem, respostaCumprimento } = require("../saudacao-automatica");

test("pergunta 'tudo bem?' é reconhecida; resposta de interesse ou texto comprido não", () => {
  for (const t of ["Bom dia Felipe, tudo bem e você?", "Oi, tudo bem?", "tudo bem?", "Td bem?", "Olá! Como vai?", "Boa tarde, tudo bom?", "Oii tudo certo?"]) {
    assert.equal(ehPerguntaTudoBem(t), true, t);
  }
  for (const t of ["Quem é?", "Pode falar", "Não tenho interesse", "Oi", "Bom dia", "Tudo sim!!", "Oi, tudo bem? Quero saber o valor do trabalho de vocês e como funciona o contrato, pode me mandar os detalhes por aqui?"]) {
    assert.equal(ehPerguntaTudoBem(t), false, t);
  }
});

test("apresentação após saudação automática: curta, período do dia e cidade", () => {
  const { introducaoAposAutomatica } = require("../saudacao-automatica");
  const tarde = introducaoAposAutomatica({ cidade: "Florianópolis" }, new Date("2026-12-03T16:30:00-03:00"));
  assert.equal(tarde.length, 3);
  assert.equal(tarde[0], "Olá, boa tarde! meu nome é Felipe, sou da Nexus");
  assert.match(tarde[1], /clínicas de Florianópolis/);
  assert.ok(tarde.every((m) => m.length <= 120));
  assert.match(introducaoAposAutomatica({}, new Date("2026-12-03T09:00:00-03:00"))[0], /bom dia/);
  assert.match(introducaoAposAutomatica({}, new Date("2026-12-03T19:00:00-03:00"))[1], /clínicas da região/);
});

test("resposta do cumprimento usa a clínica e a cidade; sem dados cai em texto genérico", () => {
  assert.equal(
    respostaCumprimento({ clinica: "Studio Tai Matte", cidade: "Chapecó" }),
    "Tudo ótimo, obrigado! Aqui é o Felipe, da Nexus. Estamos conversando com algumas clínicas de Chapecó e achei que Studio Tai Matte pode se interessar. Posso te explicar rapidinho?",
  );
  assert.equal(
    respostaCumprimento({ clinica: "Dra. Yasmin Rovaris - Clínica Estética - Harmonização facial - Preenchimento labial - Limpeza de pele Chapecó", cidade: "Chapecó" }),
    "Tudo ótimo, obrigado! Aqui é o Felipe, da Nexus. Estamos conversando com algumas clínicas de Chapecó e achei que Dra. Yasmin Rovaris pode se interessar. Posso te explicar rapidinho?",
  );
  assert.equal(
    respostaCumprimento({}),
    "Tudo ótimo, obrigado! Aqui é o Felipe, da Nexus. Estamos conversando com algumas clínicas da região e achei que a sua clínica pode se interessar. Posso te explicar rapidinho?",
  );
});
