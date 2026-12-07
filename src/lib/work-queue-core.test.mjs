import { test } from "node:test";
import assert from "node:assert/strict";
import { PROFILE_REVIEW_DAYS, REVIEW_HORIZON_DAYS, buildQueue, homeQueue, parseQueueFilter, queueSince, whenWords } from "./work-queue-core.ts";

const NOW = new Date("2026-11-18T15:00:00-03:00");
const day = (offset) => new Date(NOW.getTime() + offset * 86_400_000);
const student = (id, fields = {}) => ({ id, name: id, createdAt: day(-90), alerts: [], reviewDate: day(90), caseStudy: { status: "concluido", updatedAt: day(-80) }, hasPlan: true, hasRecord: true, reassessDue: null, profileReviewedAt: day(-30), ...fields });
const facts = (fields = {}) => ({ students: [], records: [], familyNotes: [], checkIns: [], guidance: [], suggestions: [], planDrafts: [], ...fields });
const queue = (input, nominal = true) => buildQueue(facts(input), { now: NOW, nominal });
const kinds = (items) => items.map((item) => `${item.kind}:${item.subject ?? item.count}`);

test("data em palavras, pelo dia de Brasília", () => {
  assert.equal(whenWords(NOW, NOW), "hoje");
  assert.equal(whenWords(day(-1), NOW), "ontem");
  assert.equal(whenWords(day(1), NOW), "amanhã");
  assert.equal(whenWords(day(3), NOW), "em 3 dias");
  assert.equal(whenWords(day(-12), NOW), "há 12 dias");
  assert.equal(whenWords(day(-95), NOW), "há 3 meses");
  assert.equal(whenWords(day(-30), NOW), "há 30 dias");
  assert.equal(whenWords(new Date("2026-11-17T23:50:00-03:00"), new Date("2026-11-18T00:10:00-03:00")), "ontem");
  assert.equal(queueSince(NOW).toISOString(), new Date("2026-11-17T00:00:00-03:00").toISOString());
});

test("fila vazia quando nada mudou e nada vence", () => {
  const empty = queue({ students: [student("Dante")] });
  assert.deepEqual(empty, { recent: [], due: [] });
});

test("desde ontem: aulas de outras pessoas por estudante, conquista, semana, orientação e estudante novo", () => {
  const { recent } = queue({
    students: [student("Dante"), student("Ravi"), student("Aluna", { createdAt: day(-1), hasPlan: false, hasRecord: false, reviewDate: null, caseStudy: null })],
    records: [{ studentId: "Dante", date: day(0), author: "Marcos" }, { studentId: "Dante", date: day(-1), author: "Ana" }, { studentId: "Ravi", date: day(-3), author: "Ana" }],
    familyNotes: [{ studentId: "Dante", date: day(-1), author: "Carla (mãe)", note: "Apontou o nome sem ajuda!" }, { studentId: "Ravi", date: day(-8), author: "Pai", note: "Antiga" }],
    checkIns: [{ studentId: "Ravi", date: day(0), author: "Pai" }],
    guidance: [{ studentId: "Dante", date: day(0), author: "Dra. Helena" }],
  });
  assert.deepEqual(kinds(recent).sort(), ["aula:Dante", "conquista:Dante", "novo:Aluna", "orientacao:Dante", "semana:Ravi"]);
  const lesson = recent.find((item) => item.kind === "aula");
  assert.equal(lesson.title, "2 aulas registradas");
  assert.equal(lesson.detail, "por Marcos e Ana");
  assert.equal(lesson.href, "/estudantes/Dante/diario#historico-registros");
  assert.equal(lesson.when, "hoje");
  assert.equal(recent.find((item) => item.kind === "conquista").detail, "Carla (mãe): “Apontou o nome sem ajuda!”");
  assert.ok(recent.every((item) => !item.crossed), "novidade não é alerta");
  const times = recent.map((item) => item.date.getTime());
  assert.deepEqual(times, [...times].sort((a, b) => b - a), "mais recente primeiro");
});

test("estudante novo só enquanto nada foi feito", () => {
  const { recent } = queue({ students: [student("Antigo", { createdAt: day(-2), hasPlan: false, hasRecord: false }), student("Com plano", { createdAt: day(0) })] });
  assert.deepEqual(recent, []);
});

test("sugestões da IA: novas em 'desde ontem', antigas aguardando em 'vence em breve'", () => {
  const { recent, due } = queue({
    students: [student("Dante"), student("Ravi")],
    suggestions: [{ studentId: "Dante", date: day(0) }, { studentId: "Dante", date: day(-5) }, { studentId: "Ravi", date: day(-9) }],
    planDrafts: [{ studentId: "Ravi", date: day(-1) }],
  });
  assert.deepEqual(kinds(recent).sort(), ["proposta:Ravi", "sugestao:Dante"]);
  assert.equal(recent.find((item) => item.kind === "sugestao").title, "2 sugestões de atividade para avaliar");
  assert.deepEqual(kinds(due), ["sugestao:Ravi"]);
  assert.equal(due[0].title, "Sugestão de atividade aguardando");
  assert.equal(due[0].when, "há 9 dias");
  assert.equal(due[0].crossed, false);
});

test("vence em breve: ordem de data, com cor de estado só no que passou do limite", () => {
  const { due } = queue({
    students: [
      student("Lívia", { reviewDate: day(-16), alerts: [{ kind: "plano_vencido", message: "", since: day(-16) }, { kind: "sem_registro", message: "", since: day(-29) }] }),
      student("Ravi", { reviewDate: day(4), alerts: [{ kind: "sem_registro", message: "", since: day(-17) }] }),
      student("Dante", { reviewDate: day(REVIEW_HORIZON_DAYS), caseStudy: { status: "rascunho", updatedAt: day(-3) } }),
      student("Longe", { reviewDate: day(REVIEW_HORIZON_DAYS + 1) }),
    ],
  });
  assert.deepEqual(kinds(due), ["sem_registro:Lívia", "sem_registro:Ravi", "revisao:Lívia", "estudo:Dante", "revisao:Ravi", "revisao:Dante"]);
  assert.deepEqual(due.map((item) => item.when), ["há 29 dias", "há 17 dias", "há 16 dias", "há 3 dias", "em 4 dias", `em ${REVIEW_HORIZON_DAYS} dias`]);
  assert.deepEqual(due.filter((item) => item.crossed).map((item) => `${item.kind}:${item.subject}`), ["sem_registro:Lívia", "sem_registro:Ravi", "revisao:Lívia"]);
  assert.equal(due.find((item) => item.subject === "Lívia" && item.kind === "revisao").title, "Revisão do plano vencida");
  assert.equal(due.find((item) => item.subject === "Ravi" && item.kind === "revisao").title, "Revisão do plano");
  assert.equal(due.find((item) => item.subject === "Ravi" && item.kind === "revisao").href, "/estudantes/Ravi/ppi#revisao");
});

test("estudante que avança não aparece como alerta", () => {
  const { recent, due } = queue({ students: [student("Dante", { reviewDate: day(12) })], records: [{ studentId: "Dante", date: day(0), author: "Ana" }] });
  assert.ok([...recent, ...due].every((item) => !item.crossed));
  assert.deepEqual(kinds(due), ["revisao:Dante"]);
});

test("tendência e recusas viram um só item de evolução, com a frase do aviso", () => {
  const { due } = queue({
    students: [student("Ravi", { alerts: [{ kind: "tendencia", message: "Um objetivo pede atenção nas últimas aulas.", since: day(-2) }, { kind: "queda_participacao", message: "Recusou 3 das 5 últimas aulas.", since: day(-2) }] })],
  });
  assert.deepEqual(kinds(due), ["evolucao:Ravi"]);
  assert.equal(due[0].detail, "Um objetivo pede atenção nas últimas aulas.");
  assert.equal(due[0].href, "/estudantes/Ravi/linha-do-tempo");
  assert.ok(due[0].crossed);
});

test("itens de quem não está no escopo ficam de fora", () => {
  const { recent } = queue({ students: [student("Dante")], records: [{ studentId: "Outro", date: day(0), author: "Ana" }] });
  assert.deepEqual(recent, []);
});

test("sem nomes (Secretaria): números da rede ligados ao Painel", () => {
  const { recent, due } = queue({
    students: [
      student("Lívia", { reviewDate: day(-16), alerts: [{ kind: "plano_vencido", message: "", since: day(-16) }, { kind: "sem_registro", message: "", since: day(-29) }] }),
      student("Ravi", { reviewDate: day(4), alerts: [{ kind: "sem_registro", message: "", since: day(-17) }] }),
      student("Dante", { reviewDate: day(10) }),
      student("Nova", { createdAt: day(0), hasPlan: false, hasRecord: false, reviewDate: null, caseStudy: null }),
    ],
    records: [{ studentId: "Dante", date: day(0), author: "Ana" }, { studentId: "Ravi", date: day(-1), author: "Ana" }, { studentId: "Ravi", date: day(-6), author: "Ana" }],
  }, false);
  assert.deepEqual(recent.map((item) => [item.title, item.count]), [["Aulas registradas", 2], ["Estudante novo", 1]]);
  assert.deepEqual(due.map((item) => [item.title, item.count, item.crossed]), [
    ["Plano com revisão vencida", 1, true],
    ["Estudantes sem registro há 14 dias ou mais", 2, true],
    ["Revisões de plano nos próximos 30 dias", 2, false],
  ]);
  for (const item of recent) assert.equal(item.href, "/painel");
  for (const item of due) assert.equal(item.href, "/painel#atencao");
  for (const item of [...recent, ...due]) {
    assert.equal(item.subject, null);
    assert.ok(!["Lívia", "Ravi", "Dante", "Nova"].some((name) => `${item.title}${item.detail ?? ""}`.includes(name)));
  }
});

test("início: pendências juntam o que vence e o que espera decisão, o que passou do limite primeiro", () => {
  const input = queue({
    students: [student("Dante", { reviewDate: day(12) }), student("Ravi", { reviewDate: day(-11), alerts: [{ kind: "plano_vencido", since: day(-11), message: "" }] })],
    suggestions: [{ studentId: "Dante", date: day(0) }],
    records: [{ studentId: "Dante", date: day(0), author: "Ana" }],
  });
  const home = homeQueue(input);
  assert.deepEqual(home.pending.map((item) => `${item.kind}:${item.subject}:${item.badge.kind}:${item.badge.label}`), [
    "revisao:Ravi:late:Venceu há 11 dias",
    "sugestao:Dante:info:Nova",
    "revisao:Dante:soon:Vence em 12 dias",
  ]);
  assert.deepEqual(home.news.map((item) => `${item.kind}:${item.badge.label}`), ["aula:Hoje"]);
  assert.equal(home.total, 3);
  assert.deepEqual(homeQueue(input, "atividade").pending.map((item) => item.kind), ["sugestao"]);
  assert.deepEqual(homeQueue(input, "plano").pending.map((item) => item.subject), ["Ravi", "Dante"]);
  assert.equal(parseQueueFilter("registro"), "registro");
  assert.equal(parseQueueFilter("outra"), "");
  // O filtro mostra só os tipos que há para separar: aqui, plano e atividade (nada de registro).
  assert.deepEqual(home.filters, ["plano", "atividade"]);
  assert.deepEqual(homeQueue(input, "atividade").filters, ["plano", "atividade"]);
  assert.deepEqual(homeQueue(queue({ students: [student("Ravi", { reviewDate: day(5) })] })).filters, ["plano"]);
});

test("início sem nomes: a linha mostra o número, sem etiqueta de situação", () => {
  const home = homeQueue(queue({ students: [student("Ravi", { reviewDate: day(-2), alerts: [{ kind: "plano_vencido", since: day(-2), message: "" }] })] }, false));
  assert.equal(home.pending[0].count, 1);
  assert.equal(home.pending[0].badge, null);
});

test("AEE: faltas seguidas e falta de atendimento viram um item, com a frase do aviso, no filtro Registro", () => {
  const absences = { kind: "faltas_seguidas", message: "Faltou às 3 últimas aulas do AEE.", since: day(-2) };
  const gap = { kind: "sem_atendimento", message: "Sem atendimento no AEE há 20 dias.", since: day(-20) };
  const { due } = queue({ students: [student("Dante", { alerts: [absences, gap] }), student("Ravi")] });
  assert.deepEqual(kinds(due), ["aee:Dante"]);
  assert.equal(due[0].title, "Frequência no AEE pede atenção");
  assert.equal(due[0].detail, "Faltou às 3 últimas aulas do AEE. Sem atendimento no AEE há 20 dias.");
  assert.equal(due[0].href, "/estudantes/Dante/atendimentos-aee");
  assert.equal(due[0].crossed, true);
  const home = homeQueue(queue({ students: [student("Dante", { alerts: [absences] })] }), "registro");
  assert.deepEqual(home.pending.map((row) => [row.kind, row.badge.kind]), [["aee", "late"]]);
});

test("sondagem vencida e perfil sem revisão há 90 dias entram nas pendências, no filtro Plano", () => {
  assert.equal(PROFILE_REVIEW_DAYS, 90);
  const { due } = queue({
    students: [
      student("Dante", { reassessDue: day(-5) }),
      student("Ravi", { reassessDue: day(10) }),
      student("Lívia", { profileReviewedAt: day(-(PROFILE_REVIEW_DAYS + 30)) }),
      student("Ana", { profileReviewedAt: day(-(PROFILE_REVIEW_DAYS - 1)) }),
      student("Bia", { profileReviewedAt: null }),
    ],
  });
  assert.deepEqual(kinds(due).sort(), ["perfil:Lívia", "sondagem:Dante"]);
  const assessment = due.find((item) => item.kind === "sondagem");
  assert.equal(assessment.title, "Sondagem vencida");
  assert.equal(assessment.href, "/estudantes/Dante/sondagem");
  assert.equal(assessment.crossed, true);
  const profile = due.find((item) => item.kind === "perfil");
  assert.equal(profile.title, "Perfil sem revisão");
  assert.equal(profile.href, "/estudantes/Lívia/perfil");
  assert.equal(profile.crossed, false);
  const home = homeQueue(queue({ students: [student("Dante", { reassessDue: day(-5) }), student("Lívia", { profileReviewedAt: day(-120) })] }), "plano");
  assert.deepEqual(home.pending.map((row) => [row.kind, row.badge.kind, row.badge.label]), [["sondagem", "late", "Venceu há 5 dias"], ["perfil", "todo", "Revisto há 4 meses"]]);
});

test("sem nomes (Secretaria): faltas e falta de atendimento no AEE contadas, ligadas ao Painel", () => {
  const absences = { kind: "faltas_seguidas", message: "", since: day(-2) };
  const { due } = queue({ students: [student("A", { alerts: [absences] }), student("B", { alerts: [{ kind: "sem_atendimento", message: "", since: day(-20) }] }), student("C", { alerts: [absences] })] }, false);
  const row = due.find((item) => item.key === "aee");
  assert.equal(row.count, 3);
  assert.equal(row.title, "Estudantes com a frequência no AEE pedindo atenção");
  assert.equal(row.href, "/painel#atencao");
  assert.equal(row.crossed, true);
});

test("cadastros a completar: uma linha para todos, no filtro Cadastro; sem nenhum, nada", () => {
  const { pending, filters } = homeQueue(queue({ incompleteRegistries: 3 }));
  assert.deepEqual(pending.map((row) => [row.kind, row.title, row.href, row.badge.kind, row.badge.label]), [["cadastro", "Cadastros a completar", "/estudantes/completar", "todo", "3 estudantes"]]);
  assert.deepEqual(filters, ["cadastro"]);
  const [one] = homeQueue(queue({ incompleteRegistries: 1 })).pending;
  assert.deepEqual([one.title, one.badge.label], ["Cadastro a completar", "1 estudante"]);
  assert.equal(homeQueue(queue({ incompleteRegistries: 0 })).pending.length, 0);
  assert.equal(homeQueue(queue({})).pending.length, 0);
});

test("pedidos das famílias sobre os dados: quem cuida da matrícula vê o prazo mais próximo", () => {
  const { pending, filters } = homeQueue(queue({ privacyRequests: [day(9), day(2)] }));
  assert.deepEqual(pending.map((row) => [row.kind, row.title, row.href, row.badge.kind, row.badge.label]), [["pedido", "2 pedidos de famílias sobre os dados", "/privacidade", "warn", "Vence em 2 dias"]]);
  assert.deepEqual(filters, ["familia"]);
  const [late] = homeQueue(queue({ privacyRequests: [day(-1)] })).pending;
  assert.deepEqual([late.title, late.badge.kind, late.badge.label, late.crossed], ["Pedido da família sobre os dados", "late", "Venceu ontem", true]);
  const [later] = homeQueue(queue({ privacyRequests: [day(9)] })).pending;
  assert.equal(later.badge.kind, "soon");
});

test("sem nomes (Secretaria): pedidos das famílias contados, ligados à Central de privacidade", () => {
  const [open] = queue({ privacyRequests: [day(9), day(2)] }, false).due;
  assert.deepEqual([open.kind, open.count, open.title, open.href, open.crossed], ["pedido", 2, "Pedidos de famílias sobre os dados", "/privacidade", false]);
  const [late] = queue({ privacyRequests: [day(-3), day(2)] }, false).due;
  assert.equal(late.crossed, true);
});

test("combinado da reunião: a pendência diz o passo, com quem ficou e o prazo", () => {
  const agreement = (id, due) => ({ id, studentId: "Dante", step: "Comprar o velcro", owner: "Beatriz", due });
  const rows = homeQueue(queue({ students: [student("Dante")], agreements: [agreement("a", day(9)), agreement("b", day(1)), agreement("c", day(-2))] }));
  assert.deepEqual(rows.pending.map((row) => [row.kind, row.title, row.detail, row.href, row.badge.kind, row.badge.label, row.crossed]), [
    ["combinado", "Combinado da reunião", "Comprar o velcro (Beatriz)", "/estudantes/Dante/reunioes", "late", "Venceu há 2 dias", true],
    ["combinado", "Combinado da reunião", "Comprar o velcro (Beatriz)", "/estudantes/Dante/reunioes", "warn", "Vence amanhã", false],
    ["combinado", "Combinado da reunião", "Comprar o velcro (Beatriz)", "/estudantes/Dante/reunioes", "soon", "Vence em 9 dias", false],
  ]);
  assert.deepEqual(rows.filters, ["combinados"]);
  assert.deepEqual(queue({ students: [student("Dante")], agreements: [agreement("a", day(-2))] }, false).due, [], "a Secretaria não vê o combinado");
});
