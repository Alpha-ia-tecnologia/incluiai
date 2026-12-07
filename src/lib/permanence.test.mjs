import test from "node:test";
import assert from "node:assert/strict";
import { attendanceBySchool, firstSteps, median, movements, reviewsOnTime } from "./permanence.ts";

const day = (text) => new Date(`${text}T12:00:00-03:00`);
const session = (date, status) => ({ date: day(date), status });
const START = day("2026-08-01");
const NOW = day("2026-12-07");

test("mediana: do meio, e a média dos dois do meio quando é par", () => {
  assert.equal(median([]), null);
  assert.equal(median([9, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 10]), 2.5);
});

test("frequência do AEE por escola: só o período, sem contar o cancelamento da escola como falta", () => {
  const student = (school, sessions) => ({ schoolId: school, sessions });
  const rows = attendanceBySchool(
    [{ id: "e1", name: "EMEF Um" }, { id: "e2", name: "EMEF Dois" }, { id: "e3", name: "EMEF Três" }],
    [
      student("e1", [session("2026-09-01", "realizado"), session("2026-09-08", "falta"), session("2026-09-15", "cancelamento"), session("2026-07-01", "falta")]),
      student("e1", [session("2026-10-01", "realizado"), session("2026-10-08", "realizado")]),
      student("e2", [session("2026-09-01", "falta"), session("2026-09-08", "falta")]),
      student("e3", []),
    ],
    { start: START, now: NOW },
  );
  assert.deepEqual(rows.map((row) => [row.school, row.held, row.absences, row.cancelled, row.rate]), [["EMEF Dois", 0, 2, 0, 0], ["EMEF Um", 3, 1, 1, 75], ["EMEF Três", 0, 0, 0, null]]);
});

test("do cadastro ao primeiro atendimento e ao plano: mediana de quem entrou no período, e quem ainda espera", () => {
  const student = (createdAt, first, plan) => ({ createdAt: day(createdAt), firstSession: first ? day(first) : null, firstPlan: plan ? day(plan) : null });
  const steps = firstSteps([
    student("2026-09-01", "2026-09-11", "2026-09-21"),
    student("2026-09-01", "2026-09-05", null),
    student("2026-09-01", null, null),
    student("2026-06-01", "2026-06-30", "2026-07-30"), // entrou antes do período
    student("2026-09-01", "2026-03-01", "2026-03-01"), // já era atendido antes de entrar na plataforma
  ], { start: START, now: NOW });
  assert.deepEqual(steps, { entered: 4, session: { median: 7, counted: 2, waiting: 1 }, plan: { median: 20, counted: 1, waiting: 2 } });
});

test("revisões do plano no prazo, no período", () => {
  const review = (date, onTime) => ({ reviewedAt: day(date), onTime });
  assert.deepEqual(reviewsOnTime([review("2026-09-01", true), review("2026-10-01", false), review("2026-10-02", true), review("2026-05-01", false)], { start: START, now: NOW }), { total: 3, onTime: 2 });
});

test("movimento: transferências, saídas por motivo e retornos do período", () => {
  const event = (kind, date, reason = null) => ({ kind, date: day(date), reason });
  assert.deepEqual(movements([
    event("transferencia", "2026-09-01"), event("transferencia", "2026-02-01"),
    event("saida", "2026-09-01", "mudanca"), event("saida", "2026-09-02", "parou"), event("saida", "2026-09-03", "parou"),
    event("retorno", "2026-10-01"), event("ano", "2026-10-01"), event("saida", "2026-10-05", "engano"),
  ], { start: START, now: NOW }), {
    transfers: 1, returns: 1, exits: 3,
    byReason: [{ label: "Parou de frequentar", value: 2 }, { label: "Mudou de município", value: 1 }],
  });
});

test("sem início (todo o histórico): tudo conta", () => {
  assert.equal(reviewsOnTime([{ reviewedAt: day("2020-01-01"), onTime: true }], { start: null, now: NOW }).total, 1);
});
