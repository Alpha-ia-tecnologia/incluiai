import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AREAS, ITEMS, cleanAnswers, compareAreas, objectiveFromItem, objectiveSuggestions, reassessmentDue, referenceLabel, referenceYear, smallNumber } from "./assessment.ts";
import { DIMENSIONS } from "./scale.ts";

const BNCC = new Map(JSON.parse(readFileSync(new URL("../../prisma/data/bncc.json", import.meta.url), "utf8")).map((skill) => [skill.code, skill]));

test("instrumento: ids únicos, toda área com itens e códigos da BNCC que existem no ano certo", () => {
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length);
  for (const area of AREAS) assert.ok(ITEMS.some((item) => item.area === area.key), area.key);
  for (const item of ITEMS.filter((entry) => entry.bncc)) {
    const skill = BNCC.get(item.bncc);
    assert.ok(skill, `${item.id}: ${item.bncc} não existe`);
    assert.ok(skill.years.includes(`${item.year}º`), `${item.id}: ${item.bncc} é de ${skill.years}`);
  }
});

test("respostas: só itens do instrumento e níveis de 0 a 5", () => {
  const answers = cleanAnswers({ "com-01": "2", "com-02": 7, "com-03": "", "nao-existe": 1, "le-01": 0 });
  assert.equal(answers["com-01"], 2);
  assert.equal(answers["com-02"], null);
  assert.equal(answers["com-03"], null);
  assert.equal(answers["le-01"], 0);
  assert.equal("nao-existe" in answers, false);
});

test("média de apoio por área e ano de referência", () => {
  const answers = cleanAnswers({ "le-01": 0, "le-02": 1, "le-03": 2, "le-07": 2, "le-08": 2, "le-10": 4, "ma-01": 3 });
  const reading = compareAreas(answers, answers).find((row) => row.area === "leitura_escrita");
  assert.deepEqual([reading.start, reading.end, reading.change], [1.8, 1.8, 0]);
  assert.equal(referenceYear(answers, "leitura_escrita"), 1);
  assert.equal(referenceLabel(referenceYear(answers, "leitura_escrita")), "habilidades do 1º ano");
  assert.equal(referenceYear(answers, "matematica"), 0);
  assert.equal(referenceLabel(0), "ainda antes das habilidades do 1º ano");
  assert.equal(referenceYear(answers, "comunicacao"), null);
  assert.equal(referenceYear(cleanAnswers({ "le-01": 0, "le-08": 1, "le-11": 2 }), "leitura_escrita"), 3);
});

test("evolução entre aplicações e sugestões de objetivo", () => {
  const baseline = cleanAnswers({ "com-01": 4, "com-02": 4, "int-03": 5 });
  const latest = cleanAnswers({ "com-01": 2, "com-02": 3, "int-03": 5 });
  const rows = compareAreas(baseline, latest);
  assert.deepEqual(rows.find((row) => row.area === "comunicacao"), { area: "comunicacao", label: "Comunicação e linguagem", start: 4, end: 2.5, change: 1.5 });
  assert.equal(rows.find((row) => row.area === "motor").change, null);
  assert.deepEqual(objectiveSuggestions(latest).map((item) => item.id), ["int-03", "com-02"]);
});

test("prazo de reavaliação e números pequenos", () => {
  const now = new Date("2026-10-22T12:00:00Z");
  assert.equal(reassessmentDue(null, now), true);
  assert.equal(reassessmentDue(new Date("2026-09-01T12:00:00Z"), now), false);
  assert.equal(reassessmentDue(new Date("2026-06-01T12:00:00Z"), now), true);
  assert.equal(smallNumber(3), "menos de 5");
  assert.equal(smallNumber(0), "0");
  assert.equal(smallNumber(12), "12");
});

test("sugestão vira objetivo: todo item tem a ação no futuro, pronta para a frase, e uma área do plano", () => {
  for (const item of ITEMS) {
    const draft = objectiveFromItem(item.id, {});
    assert.ok(draft, item.id);
    assert.ok(Object.hasOwn(DIMENSIONS, draft.dimension), `${item.id}: ${draft.dimension}`);
    // "Dante contará objetos até 10, com…": minúscula, verbo no futuro, sem ponto final.
    assert.match(draft.action, /^\p{Ll}\S*rá [^.]*[^.\s]$/u, `${item.id}: ${draft.action}`);
  }
});

test("sugestão vira objetivo: área, ação, habilidade da BNCC e o apoio de hoje, com a meta um degrau abaixo", () => {
  assert.deepEqual(objectiveFromItem("ma-01", { "ma-01": 4 }), { dimension: "matematica", action: "contará objetos até 10", bnccCode: "EF01MA02", currentSupport: 4, targetSupport: 3 });
  // Leitura e escrita se separam no plano; a autorregulação também.
  assert.equal(objectiveFromItem("le-04", { "le-04": 3 }).dimension, "escrita");
  assert.equal(objectiveFromItem("le-08", { "le-08": 3 }).dimension, "leitura");
  assert.equal(objectiveFromItem("int-07", { "int-07": 5 }).dimension, "regulacao");
  // Sem resposta, o apoio fica como o formulário já vem.
  assert.deepEqual(objectiveFromItem("com-01", {}), { dimension: "comunicacao", action: "atenderá quando for chamado pelo nome", bnccCode: "", currentSupport: 2, targetSupport: 1 });
  assert.equal(objectiveFromItem("int-03", { "int-03": 0 }).targetSupport, 0);
  assert.equal(objectiveFromItem("nao-existe", {}), null);
});
