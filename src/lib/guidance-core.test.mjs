import { test } from "node:test";
import assert from "node:assert/strict";
import { TRIAL_OUTCOMES, guidanceItems, readGuidanceRequest, trialsOf, trialText } from "./guidance-core.ts";

test("o que testar: as estratégias e as orientações, sem repetir", () => {
  assert.deepEqual(guidanceItems({ strategiesToTry: "Temporizador visual; Escolha entre duas opções", schoolGuidance: "Usar frases curtas; temporizador visual" }), ["Temporizador visual", "Escolha entre duas opções", "Usar frases curtas"]);
  assert.deepEqual(guidanceItems({ strategiesToTry: "", schoolGuidance: "  " }), []);
});

test("cada item com a marca da escola; marca de item que saiu da orientação não conta", () => {
  const report = { strategiesToTry: "Temporizador visual; Escolha entre duas opções", schoolGuidance: "" };
  const at = new Date("2026-12-01T12:00:00Z");
  const trials = [{ item: "Temporizador visual", outcome: "ajudou", byName: "Ana", at }, { item: "Outra", outcome: "nao_ajudou", byName: "Ana", at }];
  assert.deepEqual(trialsOf(report, trials).map(({ item, trial }) => [item, trial?.outcome ?? null]), [["Temporizador visual", "ajudou"], ["Escolha entre duas opções", null]]);
});

test("resumo das marcas, em palavras", () => {
  const marks = (...outcomes) => outcomes.map((outcome) => ({ item: "x", trial: outcome ? { outcome } : null }));
  assert.equal(trialText(marks(null, null)), "Nada testado ainda");
  assert.equal(trialText(marks("ajudou", "nao_ajudou", "testamos", null)), "3 de 4 testadas, 1 ajudou");
  assert.equal(trialText(marks("ajudou", "ajudou")), "2 de 2 testadas, 2 ajudaram");
  assert.equal(trialText(marks("testamos", null)), "1 de 2 testada");
  assert.deepEqual(TRIAL_OUTCOMES, ["testamos", "ajudou", "nao_ajudou"]);
});

test("pedido de orientação: uma frase, sem passar do tamanho", () => {
  assert.deepEqual(readGuidanceRequest("  Como ajudar na hora do recreio?  "), { text: "Como ajudar na hora do recreio?" });
  assert.match(readGuidanceRequest("oi").error, /Escreva/);
  assert.equal(readGuidanceRequest("a".repeat(900)).text.length, 500);
});
