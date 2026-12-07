import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCheckIn, noticeEmail, noticeTitle } from "./family-contact.ts";
import { weekStart } from "./dates.ts";

test("semana pela segunda-feira, no horário de Brasília", () => {
  assert.equal(weekStart(new Date("2026-10-22T15:00:00Z")), "2026-10-19");
  assert.equal(weekStart(new Date("2026-10-19T02:00:00Z")), "2026-10-12");
  assert.equal(weekStart(new Date("2026-10-25T23:00:00Z")), "2026-10-19");
});

test("o e-mail não leva dado do estudante", () => {
  const { subject, text } = noticeEmail("https://incluiedu.municipio.gov.br/");
  assert.match(text, /https:\/\/incluiedu\.municipio\.gov\.br\/avisos/);
  assert.doesNotMatch(`${subject} ${text}`, /Dante|relatório|material|plano/i);
});

test("títulos dos avisos e a resposta da semana", () => {
  assert.equal(noticeTitle("relatorio_validado", "Dante"), "O relatório do período de Dante está disponível");
  assert.equal(noticeTitle("familia_conquista", "Dante"), "A família de Dante contou uma conquista de casa");
  assert.equal(noticeTitle("atividade_casa_feita", "Dante"), "A família de Dante fez a atividade de casa");
  assert.equal(noticeTitle("recado_escola", "Dante"), "A escola deixou um recado sobre Dante");
  assert.equal(noticeTitle("reuniao_marcada", "Dante"), "A escola marcou uma reunião sobre Dante");
  assert.equal(noticeTitle("reuniao_cancelada", "Dante"), "A escola cancelou a reunião sobre Dante");
  assert.equal(noticeTitle("recado_respondido", "Dante"), "A família de Dante respondeu ao recado da escola");
  assert.equal(noticeTitle("escola_respondeu", "Dante"), "A escola respondeu o que vocês contaram sobre Dante");
  assert.deepEqual(cleanCheckIn([" Dormiu bem ", "Dormiu bem", ""], "  "), { answers: ["Dormiu bem"], note: null });
  assert.deepEqual(cleanCheckIn([], "Foi ao parque."), { answers: [], note: "Foi ao parque." });
  assert.match(cleanCheckIn([], " ").error, /Marque pelo menos uma opção/);
});
