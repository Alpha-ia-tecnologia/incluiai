import { test } from "node:test";
import assert from "node:assert/strict";
import { OBJECTIVE_DUE_PROBLEM, dueFromWeeks, objectiveDeadline, objectiveDue, objectiveDueProblem, weeksUntil } from "./objective-deadline.ts";

const at = (iso) => new Date(`${iso}-03:00`);
const now = at("2026-12-06T10:00:00");

test("até quando: a data marcada; sem ela, o início mais as semanas do prazo", () => {
  assert.equal(objectiveDue({ createdAt: at("2026-11-01T09:00:00"), deadlineWeeks: 6, dueAt: null }).getTime(), at("2026-12-13T12:00:00").getTime());
  const marked = at("2027-01-20T12:00:00");
  assert.equal(objectiveDue({ createdAt: at("2026-11-01T09:00:00"), deadlineWeeks: 6, dueAt: marked }), marked);
});

test("selo do prazo: até a data quando falta tempo; perto, hoje ou vencido pelo dia de Brasília", () => {
  const due = (iso) => ({ createdAt: at("2026-10-01T09:00:00"), deadlineWeeks: 6, dueAt: at(`${iso}T12:00:00`) });
  assert.deepEqual(objectiveDeadline(due("2027-01-20"), now), { state: "no_prazo", days: 45, label: "até 20/01" });
  assert.deepEqual(objectiveDeadline(due("2026-12-16"), now), { state: "em_breve", days: 10, label: "vence em 10 dias" });
  assert.deepEqual(objectiveDeadline(due("2026-12-07"), now), { state: "em_breve", days: 1, label: "vence amanhã" });
  assert.deepEqual(objectiveDeadline(due("2026-12-06"), now), { state: "hoje", days: 0, label: "vence hoje" });
  assert.deepEqual(objectiveDeadline(due("2026-12-05"), now), { state: "vencida", days: 1, label: "venceu há 1 dia" });
  assert.deepEqual(objectiveDeadline(due("2026-11-26"), now), { state: "vencida", days: 10, label: "venceu há 10 dias" });
});

test("prazo em semanas vira data, ao meio-dia de Brasília", () => {
  assert.equal(dueFromWeeks(6, now).getTime(), at("2027-01-17T12:00:00").getTime());
});

test("nova data-limite: depois de hoje e no máximo um ano à frente", () => {
  assert.equal(objectiveDueProblem(at("2026-12-07T12:00:00"), now), null);
  assert.equal(objectiveDueProblem(at("2026-12-06T12:00:00"), now), OBJECTIVE_DUE_PROBLEM.past);
  assert.equal(objectiveDueProblem(new Date(Number.NaN), now), OBJECTIVE_DUE_PROBLEM.missing);
  assert.equal(objectiveDueProblem(at("2028-01-10T12:00:00"), now), OBJECTIVE_DUE_PROBLEM.far);
});

test("as semanas da frase do objetivo acompanham a data-limite", () => {
  assert.equal(weeksUntil(at("2026-11-01T09:00:00"), at("2026-12-13T12:00:00")), 6);
  assert.equal(weeksUntil(at("2026-11-01T09:00:00"), at("2026-11-03T12:00:00")), 1);
  assert.equal(weeksUntil(at("2026-11-01T09:00:00"), at("2026-12-16T12:00:00")), 7);
});
