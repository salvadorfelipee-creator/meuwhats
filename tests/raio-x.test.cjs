// node --test tests/raio-x.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const raioX = require("../raio-x");

const N3150 = "1519956041191918";
const N3180 = "1512976205221650";
const SEM_CODIGO = "Olá! Estou fazendo o Raio-X no site e prefiro fazer com um especialista, numa reunião um a um.";
const COM_CODIGO = "Oi! Aqui é Ana. Fiz o Raio-X da minha clínica e quero a chamada de vídeo gratuita com um especialista. Código: RX-ABC234";

function falso() {
  const feito = { enviadas: [], notas: [], tags: new Map(), pausa: null, passo: null };
  const db = {
    raioXObter: async () => raioX.limpar({ codigo: "RX-ABC234", nome: "Ana Souza", areas: [["Agenda", 40]], geral: 40 }),
    pausarBot: async (_de, _n, ate) => { feito.pausa = ate; },
    setFluxoPasso: async (_de, _n, passo) => { feito.passo = passo; },
    insertMessage: async (m) => { feito.notas.push(m); },
    tagEncontrarOuCriar: async (_n, nome) => nome,
    adicionarTagConversaSeAusente: async (n, _de, nome) => { feito.tags.set(`${n}|${nome}`, Date.now()); },
    tagDaConversaDesde: async (n, _de, nome) => feito.tags.get(`${n}|${nome}`) || null,
  };
  const tratar = (corpo, businessNumberId = N3150) =>
    raioX.tratarMensagem(db, { de: "5547999999999", businessNumberId, corpo, quando: Date.now(), enviar: async (t) => feito.enviadas.push(t) });
  return { db, feito, tratar };
}

for (const numero of [N3150, N3180]) {
  test(`mensagem com código em ${numero}: saudação nova, pausa, etiqueta e nota`, async () => {
    const { feito, tratar } = falso();
    assert.equal(await tratar(COM_CODIGO, numero), true);
    assert.deepEqual(feito.enviadas, [[
      "Oi, Ana! 👋 Recebi o seu Raio-X e já vi onde sua clínica mais perde pacientes: *Agenda*, a menor nota do seu resultado (40/100).",
      "Na chamada de vídeo gratuita de 20 a 30 minutos eu te mostro como corrigir isso, olhando só a sua clínica.",
      "Qual período eu reservo para você: manhã, tarde ou noite?",
    ].join("\n\n")]);
    assert.ok(feito.pausa > Date.now());
    assert.equal(feito.passo, raioX.PASSO);
    assert.ok(feito.tags.has(`${numero}|Raio-X`));
    assert.match(feito.notas[0].body, /Prometido: chamada de vídeo gratuita de 20 a 30 minutos\.$/);
  });
}

test("mensagem sem código: resposta própria, pausa e etiqueta", async () => {
  const { feito, tratar } = falso();
  assert.equal(await tratar(SEM_CODIGO), true);
  assert.deepEqual(feito.enviadas, ["Oi! 👋 Vamos fazer o Raio-X juntos, numa chamada gratuita um a um. Qual o seu nome, o nome da clínica e o melhor período para você?"]);
  assert.ok(feito.pausa > Date.now());
  assert.equal(feito.passo, raioX.PASSO);
  assert.ok(feito.tags.has(`${N3150}|Raio-X`));
});

test("outro número ou outro texto não é Raio-X", async () => {
  const { tratar } = falso();
  assert.equal(await tratar(SEM_CODIGO, "999"), false);
  assert.equal(await tratar(COM_CODIGO, "999"), false);
  assert.equal(await tratar("Quero o Raio-X"), false);
});

test("quem já mandou não recebe o convite, mesmo no outro número da Nexus", async () => {
  const { db, tratar } = falso();
  assert.equal(await raioX.jaPediu(db, "5547999999999", N3150), false);
  await tratar(SEM_CODIGO, N3180);
  assert.equal(await raioX.jaPediu(db, "5547999999999", N3150), true);
  assert.equal(await raioX.jaPediu(db, "5547999999999", "999"), false);
});

test("nota funciona sem os campos de perfil", () => {
  for (const perfil of [undefined, [], [["Versão da página", "b"]]]) {
    const r = raioX.limpar({ codigo: "RX-ABC234", perfil, areas: [["Agenda", 40], ["Site", 90]], geral: 65 });
    const nota = raioX.formatarNota(r);
    assert.doesNotMatch(nota, /undefined|null|\n\n\n/);
    assert.match(nota, /Nota geral: 65\/100/);
    assert.match(nota, /Prometido: chamada de vídeo gratuita de 20 a 30 minutos\./);
  }
});

test("rastreio: só o link da página do Raio-X vira link rastreado", async () => {
  const criados = [];
  const db = { rastreioCriar: async (phone, n, url) => { criados.push([phone, n, url]); return "tok123"; } };
  const base = "https://meuwhats.onrender.com";
  const pagina = "https://nexussite-br.vercel.app/raio-x/";
  assert.equal(await raioX.linkRastreado(db, { phone: "55479", businessNumberId: N3150, url: pagina, base }), `${base}/r/tok123`);
  assert.deepEqual(criados, [["55479", N3150, pagina]]);
  const presente = "https://nexussite-br.vercel.app/raio-x/mensagens-completas-7kq2mx/";
  assert.equal(await raioX.linkRastreado(db, { phone: "55479", businessNumberId: N3150, url: presente, base }), presente);
  assert.equal(await raioX.linkRastreado(db, { phone: "55479", businessNumberId: N3150, url: "https://outro.com/raio-x/", base }), "https://outro.com/raio-x/");
  const quebrado = { rastreioCriar: async () => { throw new Error("banco fora"); } };
  assert.equal(await raioX.linkRastreado(quebrado, { phone: "1", businessNumberId: N3150, url: pagina, base }), pagina);
});

test("rastreio: clique etiqueta a conversa, registra só o primeiro na linha do tempo e devolve o destino", async () => {
  const feito = { tags: [], atividades: [] };
  const linhas = { tok1: { phone: "55479", business_id: N3150, destino: "https://nexussite-br.vercel.app/raio-x/", primeiro: true } };
  const db = {
    rastreioClicar: async (t) => { const l = linhas[t]; if (l) linhas[t] = { ...l, primeiro: false }; return l || null; },
    tagEncontrarOuCriar: async (_n, nome) => nome,
    adicionarTagConversaSeAusente: async (n, phone, nome) => { feito.tags.push([n, phone, nome]); },
    atividadeRegistrar: async (a) => { feito.atividades.push(a); },
  };
  assert.equal(await raioX.registrarClique(db, "tok1"), "https://nexussite-br.vercel.app/raio-x/");
  assert.equal(await raioX.registrarClique(db, "tok1"), "https://nexussite-br.vercel.app/raio-x/");
  assert.deepEqual(feito.tags[0], [N3150, "55479", "Abriu o Raio-X"]);
  assert.equal(feito.atividades.length, 1);
  assert.equal(await raioX.registrarClique(db, "inexistente"), null);
});
