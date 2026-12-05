import { test } from "node:test";
import assert from "node:assert/strict";
import { buildObjectiveDescription } from "./objective.ts";

test("objetivo em palavras: a condição diz o apoio, sem o código da escala", () => {
  const text = buildObjectiveDescription({ studentName: "Dante Oliveira", action: "identificará seu nome entre 5 opções", condition: "com pista visual", criterion: "4 de 5 tentativas", deadlineWeeks: 6, currentSupport: 2 });
  assert.equal(text, "Dante identificará seu nome entre 5 opções, com pista visual, em 4 de 5 tentativas, ao longo de 6 semanas.");
});
