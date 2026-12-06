import { test } from "node:test";
import assert from "node:assert/strict";
import { STEP_DECISION, aimOf, paceEstimate, proposalText, stepHistoryText, stepLevels, stepProposal, workingStep } from "./objective-step.ts";

const day = (n) => new Date(Date.UTC(2026, 10, 1 + n, 12));
/** Aulas com os níveis dados, da mais antiga à mais recente, uma a cada `gap` dias. */
const lessons = (levels, gap = 7) => levels.map((supportLevel, index) => ({ date: day(index * gap), supportLevel }));

test("o degrau de trabalho é o apoio do início do objetivo, até a equipe mudar", () => {
  assert.equal(workingStep({ currentSupport: 3, stepSupport: null }), 3);
  assert.equal(workingStep({ currentSupport: 3, stepSupport: 2 }), 2);
});

test("a atividade mira o próximo degrau: um nível a menos de apoio, sem passar da meta", () => {
  assert.equal(aimOf(4, 1), 3);
  assert.equal(aimOf(2, 1), 1);
  assert.equal(aimOf(1, 1), 1);
});

test("com menos de 3 aulas desde a última mudança do degrau, não há proposta", () => {
  assert.equal(stepProposal(lessons([3, 2]), { step: 3, target: 1, since: null }), null);
  // Aulas nos dias 0, 7, 14 e 21; mudança no dia 15: só uma aula depois dela.
  assert.equal(stepProposal(lessons([2, 2, 2, 2]), { step: 3, target: 1, since: day(15) }), null);
});

test("as 3 últimas aulas com menos apoio que o degrau: propõe subir um degrau", () => {
  assert.deepEqual(stepProposal(lessons([3, 2, 2, 1]), { step: 3, target: 1, since: null }), {
    direction: "subir", from: 3, to: 2, reason: "As 3 últimas aulas saíram com menos apoio que Modelo.",
  });
});

test("as 3 últimas aulas com mais apoio que o degrau: propõe descer um degrau", () => {
  assert.deepEqual(stepProposal(lessons([4, 4, 5]), { step: 3, target: 1, since: null }), {
    direction: "descer", from: 3, to: 4, reason: "As 3 últimas aulas precisaram de mais apoio que Modelo.",
  });
});

test("aulas em torno do degrau: propõe manter", () => {
  assert.deepEqual(stepProposal(lessons([3, 2, 3]), { step: 3, target: 1, since: null }), {
    direction: "manter", from: 3, to: 3, reason: "As 3 últimas aulas ficaram em torno de Modelo.",
  });
});

test("no degrau da meta não se propõe subir (o caminho é marcar o objetivo como alcançado), mas descer, sim", () => {
  assert.equal(stepProposal(lessons([0, 0, 0]), { step: 1, target: 1, since: null }), null);
  assert.equal(stepProposal(lessons([2, 3, 2]), { step: 1, target: 1, since: null })?.direction, "descer");
});

test("com 4 aulas ou mais, o ritmo das aulas estima em quantas semanas a meta chega", () => {
  assert.deepEqual(paceEstimate(lessons([4, 4, 3, 3]), 1), { weeks: 5, text: "No ritmo atual, meta em ~5 semanas." });
  assert.deepEqual(paceEstimate(lessons([3, 3, 2, 2]), 1), { weeks: 3, text: "No ritmo atual, meta em ~3 semanas." });
});

test("sem estimativa com poucas aulas, sem avanço ou com a meta já alcançada", () => {
  assert.equal(paceEstimate(lessons([4, 3, 2]), 1), null);
  assert.equal(paceEstimate(lessons([3, 3, 3, 3]), 1), null);
  assert.equal(paceEstimate(lessons([2, 3, 3, 4]), 1), null);
  assert.equal(paceEstimate(lessons([2, 1, 1, 1]), 1), null);
  assert.equal(paceEstimate([3, 3, 2, 2].map((supportLevel) => ({ date: day(0), supportLevel })), 1), null);
});

test("num ritmo muito lento, diz que a meta passa de um ano", () => {
  assert.deepEqual(paceEstimate(lessons([5, 5, 5, 5, 5, 4], 14), 0), { weeks: 56, text: "No ritmo atual, a meta passa de um ano." });
});

test("para quem escreve a atividade: o degrau de trabalho, o que a atividade mira e a meta", () => {
  assert.deepEqual(stepLevels({ currentSupport: 4, stepSupport: null, targetSupport: 1 }), { step: 4, aim: 3, target: 1 });
  assert.deepEqual(stepLevels({ currentSupport: 4, stepSupport: 2, targetSupport: 1 }), { step: 2, aim: 1, target: 1 });
});

test("a janela conta as aulas pelo registro: a aula de dias antes, registrada depois da mudança, entra", () => {
  const change = day(20);
  const recorded = [2, 2, 2].map((supportLevel, index) => ({ date: day(10 + index), recordedAt: day(21 + index), supportLevel }));
  assert.equal(stepProposal(recorded, { step: 3, target: 1, since: change })?.direction, "subir");
});

test("os botões e o histórico dizem a decisão em palavras", () => {
  assert.equal(STEP_DECISION.subir.button(2), "Subir o degrau para Instrução verbal");
  assert.equal(STEP_DECISION.descer.button(4), "Descer o degrau para Apoio físico parcial");
  assert.equal(STEP_DECISION.manter.button(3), "Manter em Modelo");
  assert.equal(stepHistoryText({ direction: "subir", fromLevel: 4, toLevel: 3 }), "Subiu de Apoio físico parcial para Modelo");
  assert.equal(stepHistoryText({ direction: "descer", fromLevel: 2, toLevel: 3 }), "Desceu de Instrução verbal para Modelo");
  assert.equal(stepHistoryText({ direction: "manter", fromLevel: 3, toLevel: 3 }), "Manteve em Modelo");
});

test("a proposta em uma frase: o que os registros mostraram e o que propõem", () => {
  assert.equal(proposalText({ direction: "subir", from: 3, to: 2, reason: "As 3 últimas aulas saíram com menos apoio que Modelo." }), "As 3 últimas aulas saíram com menos apoio que Modelo. Os registros propõem subir para Instrução verbal.");
  assert.equal(proposalText({ direction: "descer", from: 3, to: 4, reason: "As 3 últimas aulas precisaram de mais apoio que Modelo." }), "As 3 últimas aulas precisaram de mais apoio que Modelo. Os registros propõem descer para Apoio físico parcial.");
  assert.equal(proposalText({ direction: "manter", from: 3, to: 3, reason: "As 3 últimas aulas ficaram em torno de Modelo." }), "As 3 últimas aulas ficaram em torno de Modelo. Os registros pedem manter o degrau.");
});
