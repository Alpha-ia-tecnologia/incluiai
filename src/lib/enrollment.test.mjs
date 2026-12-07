import test from "node:test";
import assert from "node:assert/strict";
import { EXIT_REASONS, TO_FILL, exitReason, missingFields, missingText, nextGrade, readYearTurn, yearTurnChoice, yearTurnHref } from "./enrollment.ts";

const complete = { gradeYear: "2º ano", className: "Turma B", shift: "manha", guardianName: "Ana Souza" };

test("cadastro completo não tem campo a completar", () => {
  assert.deepEqual(missingFields(complete), []);
  assert.equal(missingText(complete), "");
});

test("o que veio do Censo como 'A informar' falta, na ordem da ficha", () => {
  const fromCensus = { gradeYear: TO_FILL, className: "Turma B", shift: TO_FILL, guardianName: TO_FILL };
  assert.deepEqual(missingFields(fromCensus), ["gradeYear", "shift", "guardianName"]);
  assert.equal(missingText(fromCensus), "Falta ano, turno e responsável");
  assert.equal(missingText({ ...complete, className: " " }), "Falta turma");
});

test("saída: cada motivo diz a situação; motivo desconhecido não existe", () => {
  assert.equal(exitReason("outra_rede")?.status, "transferido");
  assert.equal(exitReason("concluiu")?.status, "inativo");
  assert.equal(exitReason("qualquer"), null);
  for (const reason of EXIT_REASONS) assert.ok(["transferido", "inativo"].includes(reason.status));
});

test("virada do ano: o próximo ano, com a etapa", () => {
  assert.deepEqual(nextGrade("2º ano"), { gradeYear: "3º ano", stage: "anos_iniciais" });
  assert.deepEqual(nextGrade("Pré II"), { gradeYear: "1º ano", stage: "anos_iniciais" });
  assert.deepEqual(nextGrade("5º ano"), { gradeYear: "6º ano", stage: "anos_finais" });
  assert.deepEqual(nextGrade("9º ano"), { gradeYear: "1ª série (Ensino Médio)", stage: "ensino_medio" });
  assert.equal(nextGrade("3ª série (Ensino Médio)"), null);
  assert.equal(nextGrade("EJA — anos iniciais"), null);
  assert.equal(nextGrade("Multisseriada"), null);
  assert.equal(nextGrade(TO_FILL), null);
});

test("virada do ano: sugere avançar, menos onde a rede pode terminar ou não há próximo ano", () => {
  assert.equal(yearTurnChoice("2º ano"), "avanca");
  assert.equal(yearTurnChoice("5º ano"), "avanca");
  assert.equal(yearTurnChoice("9º ano"), "depois");
  assert.equal(yearTurnChoice("Multisseriada"), "depois");
});

test("virada do ano: o resultado volta na tela em palavras", () => {
  const query = Object.fromEntries(new URL(yearTurnHref("e1|Turma B", { moved: 3, stayed: 1, closed: 0, skipped: 1 }), "http://x").searchParams);
  assert.equal(query.turma, "e1|Turma B");
  assert.equal(readYearTurn(query), "3 estudantes avançaram, 1 continua no mesmo ano, 1 já tinha mudado.");
  assert.equal(readYearTurn({ feito: "abc" }), "");
  assert.equal(readYearTurn({}), "");
});
