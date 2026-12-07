import test from "node:test";
import assert from "node:assert/strict";
import { consentStatus, consentTotals, paperRefusal } from "./paper-consent.ts";

const at = new Date("2026-12-01T15:00:00-03:00");
const portal = { aiUse: true, decidedVia: "portal", updatedAt: at };

test("situação da autorização de IA: sem decisão, pelo portal ou no papel", () => {
  assert.deepEqual(consentStatus(null), { key: "sem_decisao", kind: "todo", label: "Sem decisão", detail: "" });
  assert.deepEqual(consentStatus(portal), { key: "autorizada", kind: "done", label: "IA autorizada", detail: "no portal, em 01 de dez. de 2026" });
  const paper = consentStatus({ aiUse: false, decidedVia: "papel", updatedAt: at });
  assert.deepEqual([paper.key, paper.kind, paper.label, paper.detail], ["nao_autorizada", "off", "IA não autorizada", "no termo em papel, em 01 de dez. de 2026"]);
});

test("X de Y: só quem autorizou conta; sem decisão é o que falta imprimir", () => {
  assert.deepEqual(consentTotals([null, portal, { ...portal, aiUse: false }, null]), { total: 4, authorized: 1, undecided: 2 });
  assert.deepEqual(consentTotals([]), { total: 0, authorized: 0, undecided: 0 });
});

test("termo em papel: só com a rede liberada e sem decisão da família no portal", () => {
  assert.match(paperRefusal({ enabled: false, consent: null }), /Secretaria/);
  assert.match(paperRefusal({ enabled: true, consent: portal }), /portal/);
  assert.equal(paperRefusal({ enabled: true, consent: null }), null);
  assert.equal(paperRefusal({ enabled: true, consent: { ...portal, decidedVia: "papel" } }), null, "um termo novo troca o anterior");
});
