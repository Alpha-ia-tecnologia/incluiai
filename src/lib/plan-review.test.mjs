import { test } from "node:test";
import assert from "node:assert/strict";
import { REVIEW_CHOICE, REVIEW_PROBLEM, carriedInput, carriedObjectives, openObjectives, reviewChoiceOf, reviewDecisions, reviewReading, reviewSummaryText } from "./plan-review.ts";

const objectives = [
  { id: "o1", action: "pedirá ajuda com a prancha", status: "ativo" },
  { id: "o2", action: "identificará o próprio nome", status: "em_revisao" },
  { id: "o3", action: "contará até 10", status: "alcancado" },
];

test("na revisão entram os objetivos ainda abertos: ativos e em revisão", () => {
  assert.deepEqual(openObjectives(objectives).map((objective) => objective.id), ["o1", "o2"]);
});

test("cada escolha leva a uma situação: manter fica ativo, ajustar vai para revisão, alcançado vira conquista", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(REVIEW_CHOICE).map(([key, choice]) => [key, choice.status])), { manter: "ativo", ajustar: "em_revisao", alcancado: "alcancado" });
});

test("as decisões vêm do formulário, uma por objetivo aberto; faltando uma, o problema aponta o objetivo", () => {
  const form = new Map([["decisao-o1", "manter"], ["decisao-o2", "ajustar"], ["decisao-o3", "manter"]]);
  assert.deepEqual(reviewDecisions(openObjectives(objectives), (name) => form.get(name) ?? null), {
    decisions: [{ id: "o1", action: "pedirá ajuda com a prancha", choice: "manter" }, { id: "o2", action: "identificará o próprio nome", choice: "ajustar" }],
    problems: [],
  });
  const missing = reviewDecisions(openObjectives(objectives), (name) => (name === "decisao-o1" ? "outra" : null));
  assert.deepEqual(missing.problems, [{ field: "decisao-o1", message: REVIEW_PROBLEM.choice }, { field: "decisao-o2", message: REVIEW_PROBLEM.choice }]);
});

test("o resumo sai montado das escolhas, com o que mais a equipe decidiu no fim", () => {
  const text = reviewSummaryText([
    { action: "pedirá ajuda com a prancha", choice: "manter" },
    { action: "identificará o próprio nome", choice: "ajustar" },
    { action: "contará até 10", choice: "alcancado" },
    { action: "esperará a vez", choice: "manter" },
  ], "  Reduzir a pista visual na sala comum. ");
  assert.equal(text, "Mantidos: pedirá ajuda com a prancha; esperará a vez.\nPara ajustar: identificará o próprio nome.\nAlcançado: contará até 10.\n\nReduzir a pista visual na sala comum.");
  assert.equal(reviewSummaryText([{ action: "contará até 10", choice: "manter" }], ""), "Mantido: contará até 10.");
  assert.equal(reviewSummaryText([], "Plano sem objetivos abertos; equipe vai propor novos."), "Plano sem objetivos abertos; equipe vai propor novos.");
});

test("sem objetivo aberto, a revisão precisa dizer o que a equipe decidiu", () => {
  assert.deepEqual(reviewDecisions([], () => null).problems, []);
  assert.equal(reviewSummaryText([], "  "), "");
  assert.equal(REVIEW_PROBLEM.summary, "Conte o que a equipe decidiu na revisão.");
});

test("o plano seguinte traz os objetivos que ficaram abertos; os mantidos (ativos) já vêm marcados", () => {
  assert.deepEqual(carriedObjectives(objectives).map(({ id, checked }) => ({ id, checked })), [{ id: "o1", checked: true }, { id: "o2", checked: false }]);
});

test("na revisão, cada objetivo começa na escolha que reflete onde está: ativo em manter, em revisão em ajustar", () => {
  assert.equal(reviewChoiceOf("ativo"), "manter");
  assert.equal(reviewChoiceOf("em_revisao"), "ajustar");
});

test("cada objetivo na revisão mostra onde está: o último degrau e a meta, ou que ainda não tem aula", () => {
  assert.deepEqual(reviewReading(null, 1), { reached: false, text: "Ainda sem registro de aula." });
  assert.deepEqual(reviewReading(3, 1), { reached: false, text: "Último registro: Modelo · meta: Supervisão." });
  assert.deepEqual(reviewReading(1, 1), { reached: true, text: "Os registros mostram a meta alcançada (Supervisão)." });
  assert.deepEqual(reviewReading(0, 1), { reached: true, text: "Os registros mostram a meta alcançada (Independente)." });
});

test("o objetivo trazido ao plano seguinte começa do apoio da última aula, com quem acompanha, os degraus e o prazo em semanas", () => {
  const objective = { action: "pedirá ajuda", condition: "com a prancha", criterion: "em 4 de 5 tentativas", dimension: "comunicacao", bnccCode: null, currentSupport: 4, targetSupport: 2, followedBy: "aee", deadlineWeeks: 8 };
  assert.deepEqual(carriedInput(objective, 3), { action: "pedirá ajuda", condition: "com a prancha", criterion: "em 4 de 5 tentativas", dimension: "comunicacao", bnccCode: "", currentSupport: 3, targetSupport: 2, followedBy: "aee", deadlineWeeks: 8 });
  assert.equal(carriedInput(objective, null).currentSupport, 4);
});
