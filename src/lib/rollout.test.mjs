import test from "node:test";
import assert from "node:assert/strict";
import { ROLLOUT_TARGET, rolloutOf } from "./rollout.ts";

const empty = { id: "e1", name: "EMEF Um", managers: 0, teachers: 0, aeeTeachers: 0, classes: 0, censusAt: null, students: 0, families: 0, decided: 0 };
const ready = { ...empty, managers: 1, teachers: 3, aeeTeachers: 1, classes: 4, censusAt: new Date("2026-11-20T12:00:00-03:00"), students: 10, families: 8, decided: 9 };
const of = (facts, viewer = "escola") => rolloutOf({ ...empty, ...facts }, viewer);

test("escola vazia: nada feito, e o primeiro passo é a conta da gestão", () => {
  const school = of({});
  assert.deepEqual(school.steps.map((step) => step.key), ["gestao", "censo", "turmas", "estudantes", "professores", "familias", "autorizacoes"]);
  assert.equal(school.done, 0);
  assert.equal(school.next.key, "gestao");
  assert.ok(school.steps.every((step) => step.kind === "todo"));
});

test("escola pronta: todos feitos, sem próximo passo", () => {
  const school = rolloutOf(ready, "escola");
  assert.equal(school.done, school.steps.length);
  assert.equal(school.next, null);
});

test("professores: só um lado (sala comum ou AEE) fica em andamento", () => {
  const step = of({ teachers: 2 }).steps.find((item) => item.key === "professores");
  assert.deepEqual([step.kind, step.detail], ["doing", "2 da sala comum; falta o AEE"]);
  assert.equal(of({ aeeTeachers: 1 }).steps.find((item) => item.key === "professores").detail, "1 do AEE; falta a sala comum");
});

test("famílias e autorizações: porcentagem, feito a partir da meta", () => {
  assert.equal(ROLLOUT_TARGET, 80);
  const step = (facts, key) => of(facts).steps.find((item) => item.key === key);
  assert.deepEqual([step({ students: 10, families: 3 }, "familias").kind, step({ students: 10, families: 3 }, "familias").detail], ["doing", "3 de 10 (30%)"]);
  assert.equal(step({ students: 10, families: 8 }, "familias").kind, "done");
  assert.equal(step({ students: 0 }, "familias").kind, "todo");
  assert.equal(step({ students: 4, decided: 1 }, "autorizacoes").detail, "1 de 4 (25%)");
});

test("a Secretaria só recebe o link do que é dela; Censo, família e autorização são da escola", () => {
  const byHand = (viewer) => of({}, viewer).steps.filter((step) => step.href === null).map((step) => step.key);
  assert.deepEqual(byHand("rede"), ["censo", "familias", "autorizacoes"]);
  assert.deepEqual(byHand("escola"), []);
  assert.equal(of({}).steps.find((step) => step.key === "censo").href, "/censo/escolas/e1");
});
