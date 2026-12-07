import test from "node:test";
import assert from "node:assert/strict";
import { closePeriods, closeState, closeTotals, findPeriod, reportFor } from "./period-close.ts";

const at = (day) => new Date(`${day}T12:00:00-03:00`);

test("fechamento: o semestre atual e os três anteriores", () => {
  const periods = closePeriods(at("2026-12-06"));
  assert.deepEqual(periods.map((period) => period.key), ["2026-2", "2026-1", "2025-2", "2025-1"]);
  assert.deepEqual(periods[0], { key: "2026-2", label: "2º semestre de 2026", start: "2026-07-01", end: "2026-12-31" });
  assert.deepEqual(periods[1], { key: "2026-1", label: "1º semestre de 2026", start: "2026-01-01", end: "2026-06-30" });
});

test("fechamento: em janeiro e julho ainda é o semestre que acabou; o endereço escolhe outro", () => {
  assert.equal(findPeriod("", at("2026-12-06")).key, "2026-2");
  assert.equal(findPeriod("", at("2027-01-15")).key, "2026-2");
  assert.equal(findPeriod("", at("2026-07-10")).key, "2026-1");
  assert.equal(findPeriod("", at("2027-02-01")).key, "2027-1");
  assert.equal(findPeriod("2025-1", at("2026-12-06")).key, "2025-1");
  assert.equal(findPeriod("1999-1", at("2026-12-06")).key, "2026-2");
});

const report = (id, start, end, extra = {}) => ({ id, status: "rascunho", periodStart: at(start), periodEnd: at(end), createdAt: at("2026-12-01"), familyOpenedAt: null, ...extra });
const SECOND = { key: "2026-2", label: "2º semestre de 2026", start: "2026-07-01", end: "2026-12-31" };

test("fechamento: o relatório do estudante é o que termina dentro do período; com mais de um, o que termina por último", () => {
  const before = report("antes", "2026-01-01", "2026-06-30");
  const bimester = report("bimestre", "2026-07-01", "2026-09-30", { status: "validado" });
  const whole = report("semestre", "2026-07-01", "2026-12-31");
  assert.equal(reportFor([before], SECOND), null);
  assert.equal(reportFor([before, bimester], SECOND).id, "bimestre");
  assert.equal(reportFor([bimester, before, whole], SECOND).id, "semestre");
});

test("fechamento: no mesmo período, o validado vale mais que um rascunho refeito", () => {
  const done = report("validado", "2026-07-01", "2026-12-31", { status: "validado", createdAt: at("2026-11-01") });
  const again = report("rascunho", "2026-07-01", "2026-12-31");
  assert.equal(reportFor([again, done], SECOND).id, "validado");
  const newer = report("novo", "2026-07-01", "2026-12-31", { createdAt: at("2026-12-05") });
  assert.equal(reportFor([again, newer], SECOND).id, "novo");
});

test("fechamento: sem relatório, rascunho, validado e aberto pela família", () => {
  assert.equal(closeState(null), "sem_relatorio");
  assert.equal(closeState(report("r", "2026-07-01", "2026-12-31")), "rascunho");
  assert.equal(closeState(report("r", "2026-07-01", "2026-12-31", { status: "validado" })), "validado");
  assert.equal(closeState(report("r", "2026-07-01", "2026-12-31", { status: "validado", familyOpenedAt: at("2026-12-10") })), "aberto");
  assert.deepEqual(closeTotals(["rascunho", "sem_relatorio", "aberto", "rascunho"]), { sem_relatorio: 1, rascunho: 2, validado: 0, aberto: 1 });
});
