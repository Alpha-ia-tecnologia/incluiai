import { test } from "node:test";
import assert from "node:assert/strict";
import { copySections } from "./data-copy-core.ts";

const at = (text) => new Date(`${text}T12:00:00-03:00`);
const base = {
  name: "Dante Lima", birthDate: new Date("2017-04-02T00:00:00Z"), stage: "anos_iniciais", gradeYear: "2º ano", className: "Turma B", shift: "manha", status: "ativo",
  hasAEE: true, aeeFrequency: "2x por semana", supportProfessional: false, guardianName: "Carla Lima", guardianPhone: null, accessibilityNotes: null, inepId: null, cpf: null,
  createdAt: at("2026-02-10"), school: { name: "EM Sol" },
  profile: null, caseStudy: null, plans: [], diaryEntries: [], aeeSessions: [], assessments: [], reports: [], intersectorReports: [], healthReports: [], paperConsents: [],
  materials: [], activities: [], adaptedTasks: [], familyNotes: [], checkIns: [], schoolMessages: [], guidanceRequests: [], meetings: [], enrollment: [], timeline: [], consent: null, privacyRequests: [], accessLogs: [],
};
const section = (student, title) => copySections(student).find((item) => item.title === title);

test("sem registros, a cópia é só o cadastro; o que está em branco não aparece", () => {
  const sections = copySections(base);
  assert.deepEqual(sections.map((item) => item.title), ["Cadastro"]);
  const lines = Object.fromEntries(sections[0].entries[0].lines);
  assert.equal(lines["Nome"], "Dante Lima");
  assert.equal(lines["Nascimento"], "02/04/2017");
  assert.equal(lines["Turma"], "2º ano, Turma B, Manhã");
  assert.equal("CPF" in lines, false);
});

test("plano: cada objetivo com o apoio do começo e o esperado", () => {
  const student = { ...base, plans: [{ createdAt: at("2026-03-01"), status: "ativo", initialSituation: "Lê palavras.", commonRoomStrategies: null, aeeStrategies: "Jogos.", reviewDate: at("2026-12-10"), objectives: [{ description: "Ler frases", dimension: "leitura", currentSupport: 3, targetSupport: 1, status: "ativo" }], reviews: [] }] };
  const [plan] = section(student, "Planos de ensino").entries;
  assert.equal(plan.title, "Plano de 01/03/2026 (ativo)");
  assert.deepEqual(plan.lines, [["Situação inicial", "Lê palavras."], ["No AEE", "Jogos."], ["Próxima revisão", "10/12/2026"], ["Objetivo (Leitura)", "Ler frases Começou com: Modelo. Esperado: Supervisão."]]);
});

test("registros: aula, atendimento e o que a família contou, do mais novo ao mais antigo", () => {
  const entry = (date, note) => ({ date: at(date), participation: "total", supportLevel: 2, criterionMet: "sim", note, whatWorked: null, recommendation: null, authorName: "Ana" });
  const student = {
    ...base,
    diaryEntries: [entry("2026-05-01", null), entry("2026-06-01", "Leu sozinho")],
    familyNotes: [{ date: at("2026-06-02"), author: "Carla", note: "Pediu água", reply: "Que bom!" }],
    checkIns: [{ createdAt: at("2026-06-08"), authorName: "Carla", answers: '["Dormiu bem"]', note: null, reply: null }],
  };
  const lessons = section(student, "Registros de aula").entries;
  assert.deepEqual(lessons.map((item) => item.title), ["01/06/2026, por Ana", "01/05/2026, por Ana"]);
  assert.deepEqual(lessons[0].lines, [["Participação", "Participou de toda a atividade"], ["Apoio", "Instrução verbal"], ["Critério", "Atingiu o critério"], ["Observação", "Leu sozinho"]]);
  assert.deepEqual(section(student, "O que a família contou").entries.map((item) => [item.title, item.lines]), [
    ["08/06/2026, por Carla", [["Semana", "Dormiu bem"]]],
    ["02/06/2026, por Carla", [["Conquista", "Pediu água"], ["Resposta da escola", "Que bom!"]]],
  ]);
});

test("documentos: só o nome e a data do arquivo", () => {
  const student = { ...base, healthReports: [{ fileName: "laudo.pdf", createdAt: at("2026-04-01"), uploadedBy: "Ana" }] };
  assert.deepEqual(section(student, "Documentos anexados").entries, [{ title: null, lines: [["Laudo ou relatório de saúde", "laudo.pdf, anexado em 01/04/2026 por Ana"]] }]);
});

test("acessos: quem, o que fez e quando", () => {
  const student = { ...base, accessLogs: [{ actor: "Secretaria", role: "secretaria", action: "acesso justificado", detail: "Auditoria: conferir o plano", createdAt: at("2026-07-01") }] };
  assert.deepEqual(section(student, "Quem acessou os dados").entries, [{ title: null, lines: [["01/07/2026, 12:00", "Secretaria (Secretaria de Educação): acesso justificado, Auditoria: conferir o plano"]] }]);
});

test("terapeuta: o pedido da escola, a orientação e o que a escola testou", () => {
  const report = { createdAt: at("2026-05-10"), authorName: "Davi", communication: "Figuras", accessResources: "Prancha", positioning: null, facilitators: "Rotina", schoolGuidance: "Avisar antes", strategiesToTry: "Pausas curtas", sharedGoals: "Pedir ajuda", trials: [{ item: "Pausas curtas", outcome: "ajudou", byName: "Ana", at: at("2026-05-20") }] };
  const student = { ...base, intersectorReports: [report], guidanceRequests: [{ createdAt: at("2026-05-01"), authorName: "Ana", text: "Como ajudar no recreio?", answeredAt: at("2026-05-10") }] };
  const [guidance] = section(student, "Orientações do terapeuta").entries;
  assert.deepEqual(guidance.lines.at(-1), ["O que a escola testou", "Pausas curtas: ajudou (Ana, 20/05/2026)"]);
  assert.deepEqual(section(student, "Pedidos ao terapeuta").entries, [{ title: "01/05/2026, por Ana", lines: [["Pedido", "Como ajudar no recreio?"], ["Respondido em", "10/05/2026"]] }]);
});

test("autorizações: os objetivos do plano para o terapeuta", () => {
  const student = { ...base, consent: { aiUse: false, therapistLink: true, therapistGoals: true, card: false, updatedAt: at("2026-05-10"), updatedBy: "Carla" } };
  assert.ok(section(student, "Autorizações").entries[0].lines.some(([label, value]) => label === "Objetivos do plano para o terapeuta" && value === "Sim"));
});

test("reuniões: quem participou, o que foi combinado e o próximo passo", () => {
  const student = { ...base, meetings: [{ date: at("2026-08-03"), participants: '["Família","AEE"]', agreed: "Usar a prancha em casa", nextStep: "Enviar as figuras", nextOwner: "Ana", nextDue: at("2026-08-10"), doneAt: at("2026-08-09") }] };
  assert.deepEqual(section(student, "Reuniões e combinados").entries, [{ title: "03/08/2026", lines: [["Quem participou", "Família; AEE"], ["O que foi combinado", "Usar a prancha em casa"], ["Próximo passo", "Enviar as figuras (Ana, até 10/08/2026; feito em 09/08/2026)"]] }]);
});
