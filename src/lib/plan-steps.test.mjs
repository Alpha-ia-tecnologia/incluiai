import { test } from "node:test";
import assert from "node:assert/strict";
import { newPlanSteps, planDocumentSteps } from "./plan-steps.ts";

const shape = (steps) => steps.map((step) => [step.href, step.label, step.filled, step.total, Boolean(step.optional)]);

test("PAEE e PEI em passos: Censo, PAEE, PEI e equipe, cada um com quantos campos têm resposta", () => {
  const steps = planDocumentSteps("editar", {
    aeeServices: "Comunicação alternativa e aumentativa (CAA)",
    assistiveTech: "Prancha de comunicação",
    aeeTeacher: "   ",
    monitoring: "Sondagem a cada revisão",
    participants: null,
  });
  assert.deepEqual(shape(steps), [
    ["#editar-censo", "Declarado no Censo Escolar", 1, 2, false],
    ["#editar-paee", "PAEE", 1, 5, false],
    ["#editar-pei", "PEI", 1, 5, false],
    ["#editar-equipe", "Equipe", 0, 1, false],
  ]);
});

test("plano novo: começa pelo que o estudante já consegue, traz o plano anterior e termina na revisão", () => {
  const steps = newPlanSteps("novo", { initialSituation: "Identifica cores e formas", carry: { chosen: 1, total: 2 }, reviewDate: "", documents: { participants: "Família" } });
  assert.deepEqual(shape(steps), [
    ["#novo-situacao", "O que já consegue", 1, 1, false],
    ["#novo-trazer", "Trazer do plano anterior", 1, 2, true],
    ["#novo-censo", "Declarado no Censo Escolar", 0, 2, false],
    ["#novo-paee", "PAEE", 0, 5, false],
    ["#novo-pei", "PEI", 0, 5, false],
    ["#novo-equipe", "Equipe", 1, 1, false],
    ["#novo-revisao", "Revisão do plano", 0, 1, false],
  ]);
});

test("plano novo sem plano anterior: não há o passo de trazer objetivos", () => {
  const steps = newPlanSteps("novo", { initialSituation: null, carry: null, reviewDate: "2027-03-01", documents: {} });
  assert.equal(steps.some((step) => step.href === "#novo-trazer"), false);
  assert.deepEqual(shape(steps).at(-1), ["#novo-revisao", "Revisão do plano", 1, 1, false]);
});
