import test from "node:test";
import assert from "node:assert/strict";
import { demandRows, maskedCounts } from "./demands.ts";

const SEDE = { id: "e1", name: "EMEF Um", region: "Sede" };
const RURAL = { id: "e2", name: "EMEF Dois", region: "Zona rural" };
const student = (id, { study = null, plan = null, school = SEDE, support = false } = {}) => ({ id, name: `Estudante ${id}`, school, supportProfessional: support, study, plan });
const row = (students, key) => demandRows(students).find((item) => item.key === key);
const ids = (list) => list.map((item) => item.id).join();

test("demandas: cada estudante conta no que o estudo de caso indicou e no que o plano prevê", () => {
  const apoio = row([
    student("a", { study: { recursos: "Profissional de apoio; Transporte acessível" }, plan: { supportStaff: "Profissional de apoio escolar" } }),
    student("b", { study: { recursos: "Profissional de apoio" }, plan: { supportStaff: "Avaliado: não há necessidade" } }),
    student("c", { study: { recursos: "Profissional de apoio" } }),
    student("d", { plan: { supportStaff: "Profissional de apoio escolar" } }),
    student("e"),
  ], "apoio");
  assert.equal(ids(apoio.indicated), "a,b,c");
  assert.equal(ids(apoio.planned), "a,d");
  assert.equal(ids(apoio.missing), "b,c");
});

test("demandas: quem já tem profissional de apoio aparece como atendido", () => {
  const apoio = row([student("a", { study: { recursos: "Profissional de apoio" }, support: true }), student("b", { study: { recursos: "Profissional de apoio" } })], "apoio");
  assert.equal(ids(apoio.met), "a");
  assert.equal(row([student("a", { study: { recursos: "Transporte acessível" } })], "transporte").met, null);
});

test("demandas: o que cada uma olha no estudo e no plano", () => {
  const found = (key, study, plan) => { const item = row([student("a", { study, plan })], key); return [item.indicated.length, item.planned?.length ?? null]; };
  assert.deepEqual(found("sala_recursos", { recursos: "AEE na sala de recursos" }, { aeeServices: "Desenvolvimento de vida autônoma" }), [1, 1]);
  assert.deepEqual(found("interprete", { recursos: "Guia-intérprete" }, { supportStaff: "Tradutor e intérprete de Libras" }), [1, 1]);
  assert.deepEqual(found("tecnologia", { necessidades: "Tecnologia assistiva" }, { assistiveTech: "Prancha de comunicação" }), [1, 1]);
  assert.deepEqual(found("tecnologia", { recursos: "Mobiliário adaptado" }, { assistiveTech: "Mobiliário adaptado" }), [0, 0]);
  assert.deepEqual(found("mobiliario", { recursos: "Mobiliário adaptado" }, { assistiveTech: "Mobiliário adaptado" }), [1, 1]);
  assert.deepEqual(found("saude", { encaminhamentos: "Avaliação auditiva" }, { networkDemands: "Rede de saúde" }), [1, 1]);
  assert.deepEqual(found("protecao", { encaminhamentos: "Conselho Tutelar" }, { networkDemands: "Assistência social (CRAS ou CREAS)" }), [1, 1]);
  // O plano não tem campo de transporte; o estudo não tem campo de formação.
  assert.deepEqual(found("transporte", { recursos: "Transporte acessível" }, {}), [1, null]);
  const training = row([student("a", { plan: { networkDemands: "Formação em Libras" } })], "formacao");
  assert.deepEqual([training.indicated, ids(training.planned), training.missing], [null, "a", null]);
});

test("demandas: por território e escola, com quem mais precisa primeiro", () => {
  const apoio = row([
    student("a", { study: { recursos: "Profissional de apoio" } }),
    student("b", { study: { recursos: "Profissional de apoio" }, school: RURAL }),
    student("c", { study: { recursos: "Profissional de apoio" }, school: RURAL, plan: { supportStaff: "Profissional de apoio escolar" } }),
  ], "apoio");
  assert.deepEqual(apoio.bySchool.map((item) => [item.region, item.school, item.value, item.missing]), [["Zona rural", "EMEF Dois", 2, 1], ["Sede", "EMEF Um", 1, 1]]);
});

test("números pequenos: um só escondido não se descobre pela conta do total", () => {
  assert.deepEqual(maskedCounts([9, 6, 2]), ["9", "—", "menos de 5"]);
  assert.deepEqual(maskedCounts([9, 3, 2]), ["9", "menos de 5", "menos de 5"]);
  assert.deepEqual(maskedCounts([9, 6, 0]), ["9", "6", "0"]);
  assert.deepEqual(maskedCounts([3]), ["menos de 5"]);
});
