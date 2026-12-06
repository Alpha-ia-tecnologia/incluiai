import { test } from "node:test";
import assert from "node:assert/strict";
import { ADJUST_PROBLEM, activityText, activityUse, adjustProblems, adjustment, linesOf, originalOf } from "./activity-adjust.ts";

const row = {
  title: "Treino estruturado: pedir ajuda", durationMinutes: 12, materials: JSON.stringify(["Fichas", "Cronômetro"]),
  steps: JSON.stringify(["Mostre a ficha.", "Espere a resposta.", "Anote o apoio."]), responseForm: "Apontar", successCriterion: "4 de 5", planB: "Pausa curta",
  original: null,
};
const text = (extra = {}) => ({ ...activityText(row), ...extra });

test("uma linha por item: sem linhas vazias nem espaços sobrando", () => {
  assert.deepEqual(linesOf("  Mostre a ficha. \r\n\n Espere a resposta.\n  "), ["Mostre a ficha.", "Espere a resposta."]);
  assert.deepEqual(linesOf(""), []);
});

test("o texto da atividade sai das colunas salvas", () => {
  assert.deepEqual(activityText(row), {
    title: "Treino estruturado: pedir ajuda", durationMinutes: 12, materials: ["Fichas", "Cronômetro"],
    steps: ["Mostre a ficha.", "Espere a resposta.", "Anote o apoio."], responseForm: "Apontar", successCriterion: "4 de 5", planB: "Pausa curta",
  });
});

test("ajuste válido: nome, duração, passos, forma de resposta e o que observar", () => {
  assert.deepEqual(adjustProblems(text()), []);
  assert.deepEqual(adjustProblems(text({ materials: [], planB: "" })), []);
  const problems = adjustProblems(text({ title: " ", durationMinutes: 0, steps: [], responseForm: "", successCriterion: "" }));
  assert.deepEqual(problems.map((problem) => problem.field), ["title", "durationMinutes", "steps", "responseForm", "successCriterion"]);
  assert.equal(problems[1].message, ADJUST_PROBLEM.durationMinutes);
  assert.deepEqual(adjustProblems(text({ durationMinutes: 121 })).map((problem) => problem.field), ["durationMinutes"]);
  assert.deepEqual(adjustProblems(text({ durationMinutes: Number.NaN })).map((problem) => problem.field), ["durationMinutes"]);
  assert.deepEqual(adjustProblems(text({ steps: Array.from({ length: 13 }, (_, index) => `Passo ${index}`) })).map((problem) => problem.field), ["steps"]);
});

test("primeiro ajuste: a sugestão como veio fica guardada", () => {
  const changed = adjustment(row, text({ title: "Pedir ajuda com a prancha" }));
  assert.deepEqual(originalOf(changed), activityText(row));
});

test("segundo ajuste: continua guardada a sugestão de antes do primeiro", () => {
  const first = { ...row, title: "Pedir ajuda com a prancha", ...adjustment(row, text({ title: "Pedir ajuda com a prancha" })) };
  const second = adjustment(first, text({ title: "Pedir ajuda na roda", durationMinutes: 8 }));
  assert.deepEqual(originalOf(second), activityText(row));
});

test("salvar sem mudar nada, ou voltar ao texto da sugestão, não conta como ajuste", () => {
  assert.equal(adjustment(row, text()).original, null);
  const first = { ...row, steps: JSON.stringify(["Mostre a ficha."]), ...adjustment(row, text({ steps: ["Mostre a ficha."] })) };
  assert.equal(adjustment(first, activityText(row)).original, null);
  assert.equal(originalOf({ original: null }), null);
});

test("uso das sugestões: adesão entre as avaliadas e ajustadas entre as usadas", () => {
  const at = new Date();
  const use = activityUse([
    { status: "sugerida", adjustedAt: null },
    { status: "aceita", adjustedAt: at },
    { status: "aplicada", adjustedAt: null },
    { status: "aplicada", adjustedAt: at },
    { status: "rejeitada", adjustedAt: null },
  ]);
  assert.deepEqual(use, { total: 5, decided: 4, used: 3, adhesion: 75, adjusted: 2, adjustedShare: 67 });
  assert.deepEqual(activityUse([{ status: "sugerida", adjustedAt: null }]), { total: 1, decided: 0, used: 0, adhesion: null, adjusted: 0, adjustedShare: null });
});
