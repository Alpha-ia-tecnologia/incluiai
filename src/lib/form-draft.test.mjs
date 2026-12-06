import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_LIMITS, DRAFT_TEXT, draftFields, draftIsStale, draftReader, parseDraftFields } from "./form-draft.ts";

const DAY = 24 * 60 * 60 * 1000;

test("o rascunho guarda o que o formulário enviaria, sem os campos internos nem arquivos", () => {
  const fields = draftFields([
    ["queixa", "Dificuldade na leitura"],
    ["carry", "obj1"],
    ["carry", "obj2"],
    ["intent", "concluir"],
    ["$ACTION_ID_abc", ""],
    ["$ACTION_REF_1", ""],
    ["foto", { name: "x.png", size: 10 }],
  ]);
  assert.deepEqual(fields, { queixa: ["Dificuldade na leitura"], carry: ["obj1", "obj2"] });
});

test("rascunho grande é cortado: cada resposta e o total têm limite", () => {
  const long = "a".repeat(DRAFT_LIMITS.value + 50);
  assert.equal(draftFields([["texto", long]]).texto[0].length, DRAFT_LIMITS.value);
  const many = Array.from({ length: DRAFT_LIMITS.fields + 10 }, (_, index) => [`campo${index}`, "x"]);
  assert.equal(Object.keys(draftFields(many)).length, DRAFT_LIMITS.fields);
});

test("ler o rascunho como o formulário: o primeiro valor ou todos", () => {
  const read = draftReader({ queixa: ["Leitura"], carry: ["obj1", "obj2"] });
  assert.equal(read.get("queixa"), "Leitura");
  assert.equal(read.get("nada"), null);
  assert.deepEqual(read.getAll("carry"), ["obj1", "obj2"]);
  assert.deepEqual(read.getAll("nada"), []);
});

test("o rascunho salvo volta a ser lido, e o que não é rascunho vira vazio", () => {
  assert.deepEqual(parseDraftFields(JSON.stringify({ a: ["1"], b: ["2", "3"] })), { a: ["1"], b: ["2", "3"] });
  assert.deepEqual(parseDraftFields("{quebrado"), {});
  assert.deepEqual(parseDraftFields(JSON.stringify({ a: "1", b: [2], c: ["ok"] })), { c: ["ok"] });
});

test("rascunho esquecido há mais de 30 dias não volta (e é apagado)", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  assert.equal(draftIsStale(new Date(now.getTime() - 29 * DAY), now), false);
  assert.equal(draftIsStale(new Date(now.getTime() - 31 * DAY), now), true);
});

test("rascunho de antes do registro atual (outro plano começou depois) não volta", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const planStarted = new Date("2026-12-05T09:00:00Z");
  assert.equal(draftIsStale(new Date("2026-12-04T18:00:00Z"), now, planStarted), true);
  assert.equal(draftIsStale(new Date("2026-12-05T10:00:00Z"), now, planStarted), false);
  assert.equal(draftIsStale(new Date("2026-12-04T18:00:00Z"), now, null), false);
});

test("o que o rascunho diz: guardado, guardando, sem conexão e o aviso ao voltar", () => {
  assert.equal(DRAFT_TEXT.saved("14:32"), "Guardado automaticamente às 14:32.");
  assert.equal(DRAFT_TEXT.saving, "Guardando…");
  assert.equal(DRAFT_TEXT.offline, "Sem conexão: o que você escreveu continua aqui e será guardado quando a internet voltar.");
  assert.equal(DRAFT_TEXT.restored("06/12 às 14:32"), "Você continua de onde parou: o que escreveu em 06/12 às 14:32 ainda não foi salvo.");
  assert.equal(DRAFT_TEXT.newer("Prof.ª Beatriz", "06/12 às 15:00"), "Depois disso, Prof.ª Beatriz salvou em 06/12 às 15:00. Confira antes de salvar.");
  assert.equal(DRAFT_TEXT.discard, "Descartar o rascunho");
});
