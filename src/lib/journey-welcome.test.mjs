import { test } from "node:test";
import assert from "node:assert/strict";
import { showsWelcome } from "./journey-welcome.ts";

// 05/12/2026 às 10h em Brasília (13h UTC).
const now = new Date("2026-12-05T13:00:00Z");
const base = { welcomed: false, completed: 2, total: 6, firstSeen: now, now };

test("boas-vindas: aparecem no primeiro dia de uso", () => {
  assert.equal(showsWelcome(base), true);
  assert.equal(showsWelcome({ ...base, firstSeen: null }), true, "a primeira visita ainda sem marca");
  // 00h30 do mesmo dia em Brasília (03h30 UTC): o dia é o de Brasília, não o UTC.
  assert.equal(showsWelcome({ ...base, firstSeen: new Date("2026-12-05T03:30:00Z") }), true);
});

test("boas-vindas: somem sozinhas a partir do dia seguinte", () => {
  // 23h do dia 4 em Brasília (02h UTC do dia 5): já é outro dia.
  assert.equal(showsWelcome({ ...base, firstSeen: new Date("2026-12-05T02:00:00Z") }), false);
  assert.equal(showsWelcome({ ...base, firstSeen: new Date("2026-11-18T12:00:00Z") }), false);
});

test("boas-vindas: somem com Agora não ou ao começar", () => {
  assert.equal(showsWelcome({ ...base, welcomed: true }), false);
});

test("boas-vindas: não aparecem com todos os capítulos concluídos", () => {
  assert.equal(showsWelcome({ ...base, completed: 6 }), false);
  // Sem capítulos (sem estudante ainda), o primeiro dia continua com as boas-vindas.
  assert.equal(showsWelcome({ ...base, completed: 0, total: 0 }), true);
});
