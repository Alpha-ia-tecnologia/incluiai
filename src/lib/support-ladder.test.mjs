import { test } from "node:test";
import assert from "node:assert/strict";
import { supportLadder } from "./support-ladder.ts";
import { hasTeamCode } from "./without-codes.ts";

test("degraus da atividade: mais apoio, alvo e menos apoio, em palavras", () => {
  const ladder = supportLadder({ currentSupport: 3, targetSupport: 1 }, "dinossauros");
  assert.match(ladder.below, /^Mais apoio \(modelo\): /);
  assert.match(ladder.target, /^Alvo \(supervisão\): /);
  assert.match(ladder.target, /"dinossauros"/);
  for (const text of Object.values(ladder)) assert.equal(hasTeamCode(text), false, text);
});
