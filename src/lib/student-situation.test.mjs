import { test } from "node:test";
import assert from "node:assert/strict";
import { getStudentNextStep } from "./student-journey.ts";
import { compareSituation, journeyStage, studentSituation, trailMarks } from "./student-situation.ts";

const NOW = new Date("2026-12-03T15:00:00Z");
const facts = (extra = {}) => ({ id: "e1", caseStudy: null, hasProfile: false, hasPlan: false, hasObjective: false, hasPreparedActivity: false, hasDiary: false, ...extra });
const ready = facts({ caseStudy: "concluido", hasProfile: true, hasPlan: true, hasObjective: true, hasPreparedActivity: true, hasDiary: true });
const plan = (extra = {}) => ({ status: "ativo", reviewDate: new Date("2027-03-01T12:00:00Z"), createdAt: new Date("2026-08-01T12:00:00Z"), objectives: [{ status: "ativo" }], ...extra });
const day = (iso, participation = "total") => ({ date: new Date(`${iso}T12:00:00Z`), participation });

const of = (f, extra = {}) => studentSituation({ status: "ativo", facts: f, next: getStudentNextStep(f), plans: [], entries: [], now: NOW, ...extra });

test("situação: etapas a fazer pela ordem da trilha", () => {
  assert.deepEqual(of(facts()), { kind: "todo", label: "A fazer", group: "afazer", rank: 3, weight: 0 });
  assert.deepEqual([of(facts({ caseStudy: "rascunho" })).kind, of(facts({ caseStudy: "rascunho" })).label], ["doing", "Em andamento"]);
  assert.equal(of(facts({ caseStudy: "concluido" })).label, "A fazer");
  assert.equal(of(facts({ caseStudy: "concluido", hasPlan: true })).label, "Objetivo a definir");
  assert.equal(of(facts({ caseStudy: "concluido", hasPlan: true, hasObjective: true, hasProfile: true, hasPreparedActivity: true })).label, "A fazer");
});

test("situação: registro recente fica em dia; sem registro há 14 dias ou mais pede atenção", () => {
  assert.equal(of(ready, { plans: [plan()], entries: [day("2026-11-28")] }).label, "Em dia");
  const late = of(ready, { plans: [plan()], entries: [day("2026-11-02")] });
  assert.deepEqual([late.kind, late.label, late.group, late.weight], ["late", "31 dias sem registro", "atencao", 31]);
  const recent = of(ready, { plans: [plan()], entries: [day("2026-11-12")] });
  assert.ok(compareSituation(late, recent) < 0, "mais dias sem registro vem antes");
});

test("situação: revisão vencida, queda de participação e estudante fora do atendimento", () => {
  assert.equal(of(ready, { plans: [plan({ reviewDate: new Date("2026-11-20T12:00:00Z") })], entries: [day("2026-12-01")] }).label, "Revisão do plano vencida");
  const refusals = ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"].map((iso) => day(iso, "recusou"));
  assert.equal(of(ready, { plans: [plan()], entries: refusals }).kind, "warn");
  assert.deepEqual(of(ready, { status: "transferido" }), { kind: "off", label: "Transferido", group: "inativo", rank: 5, weight: 0 });
});

test("etapa: a do próximo passo; na rotina de registros, Evolução", () => {
  assert.deepEqual(journeyStage(facts(), getStudentNextStep(facts())), { key: "estudo", label: "Estudo de caso", position: 1, done: [false, false, false, false, false, false] });
  const stage = journeyStage(ready, getStudentNextStep(ready));
  assert.equal(stage.key, "evolucao");
  assert.equal(stage.done.every(Boolean), true);
});

test("marcas das abas: feito, próximo passo e o alerta da parte", () => {
  const start = facts({ caseStudy: "concluido" });
  assert.deepEqual(trailMarks({ facts: start, next: getStudentNextStep(start), plans: [], entries: [], now: NOW }), {
    "estudo-de-caso": { kind: "done", label: "feito" },
    ppi: { kind: "doing", label: "próximo passo" },
  });
  const late = trailMarks({ facts: ready, next: getStudentNextStep(ready), plans: [plan({ reviewDate: new Date("2026-11-20T12:00:00Z") })], entries: [day("2026-11-02")], now: NOW });
  assert.equal(late.ppi.kind, "warn");
  assert.equal(late.diario.kind, "late");
  assert.equal(late.perfil.kind, "done");
});
