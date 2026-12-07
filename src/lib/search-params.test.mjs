import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recoveryCodeUsedHref, objectiveAdjustHref, activitiesBatchHref, activityAdjustHref, activityNoticeHref, readActivityNotice, assessmentObjectiveHref, caseStudyHref, censusAppliedHref, diaryEditHref, diaryNoticeHref, healthReportsHref, levelsHref, materialCreatedHref, param, planHref, profileSavedHref,
  readActivitiesBatch, readAssessmentSuggestion, readCaseStudy, readCensusApplied, readDiaryNotice, readHealthReportNotice, readLevelsBatch, readMaterialCreated, readPlanNotice, readProfileSaved, readRecoveryCodeUsed,
} from "./search-params.ts";

const parse = (href) => {
  const url = new URL(href, "http://localhost");
  const query = {};
  for (const [key, value] of url.searchParams) query[key] = key in query ? [].concat(query[key], value) : value;
  return { path: url.pathname, hash: url.hash, query };
};

test("o endereço que a ação monta é o que a página lê", () => {
  for (const created of [{ source: "ia", images: 3, failed: true }, { source: "regras", images: null, failed: false }, { source: "ia", images: 0, failed: false }]) {
    assert.deepEqual(readMaterialCreated(parse(materialCreatedHref("/estudantes/e1/materiais/m1", created)).query), created);
  }
  assert.deepEqual(parse(activitiesBatchHref(4)), { path: "/estudantes", hash: "", query: { lote: "4" } });
  assert.equal(readActivitiesBatch(parse(activitiesBatchHref(4)).query), 4);
  assert.equal(readLevelsBatch(parse(levelsHref("p1", "lote-9")).query), "lote-9");
  assert.equal(parse(levelsHref("p1")).path, "/planejamento/p1/niveis");
  assert.deepEqual(readCensusApplied(parse(censusAppliedHref("s1", 2, 5)).query), { created: 2, updated: 5 });
  assert.ok(readProfileSaved(parse(profileSavedHref("e1")).query));
  const caseStudy = parse(caseStudyHref("e1", { notice: "concluido", editing: true, hash: "#aprofundar" }));
  assert.deepEqual([caseStudy.path, caseStudy.hash], ["/estudantes/e1/estudo-de-caso", "#aprofundar"]);
  assert.deepEqual(readCaseStudy(caseStudy.query), { editing: true, saved: false, concluded: true, missingAee: false });
  assert.equal(readHealthReportNotice(parse(healthReportsHref("e1", "r1", "revisado")).query, "revisado"), true);
  assert.equal(parse(healthReportsHref("e1")).path, "/estudantes/e1/estudo-de-caso/laudos");
  assert.equal(readRecoveryCodeUsed(parse(recoveryCodeUsedHref(false)).query), true);
  assert.equal(readRecoveryCodeUsed(parse(recoveryCodeUsedHref(true)).query), true);
  assert.ok(recoveryCodeUsedHref(true).startsWith("/plataforma/conta?"));
  assert.deepEqual(parse(planHref("e1", "salvo")), { path: "/estudantes/e1/ppi", hash: "", query: { aviso: "salvo" } });
  assert.deepEqual(readPlanNotice(parse(planHref("e1", "salvo")).query), { notice: "salvo", objective: null });
  // O aviso de um objetivo leva a página até ele.
  const marked = parse(planHref("e1", "alcancado", "o9"));
  assert.equal(marked.hash, "#objetivo-o9");
  assert.deepEqual(readPlanNotice(marked.query), { notice: "alcancado", objective: "o9" });
  assert.deepEqual(readPlanNotice(parse(planHref("e1", "objetivo", "o2")).query), { notice: "objetivo", objective: "o2" });
  // Objetivo vivo: ajustar (e, em revisão, voltar a trabalhar junto) e voltar a trabalhar como está.
  assert.equal(objectiveAdjustHref("e1", "o2"), "/estudantes/e1/ppi/objetivo/o2");
  assert.equal(objectiveAdjustHref("e1", "o2", { reactivate: true }), "/estudantes/e1/ppi/objetivo/o2?voltar=1");
  for (const notice of ["ajustado", "reativado"]) assert.deepEqual(readPlanNotice(parse(planHref("e1", notice, "o2")).query), { notice, objective: "o2" });
  // A sugestão da sondagem abre o formulário de objetivo do plano.
  const suggestion = parse(assessmentObjectiveHref("e1", "ma-01"));
  assert.deepEqual([suggestion.path, suggestion.hash], ["/estudantes/e1/ppi", "#novo-objetivo"]);
  assert.equal(readAssessmentSuggestion(suggestion.query), "ma-01");
});

test("parâmetro repetido vale o primeiro; valor fora do formato não vira aviso", () => {
  assert.equal(param(["1", "2"]), "1");
  assert.equal(param(undefined), "");
  assert.equal(readMaterialCreated({ criado: "outro" }), null);
  assert.equal(readMaterialCreated({ criado: "ia", imagens: "-1" }).images, null);
  assert.equal(readActivitiesBatch({ lote: "3x" }), null);
  assert.equal(readCensusApplied({ aplicado: "2-x" }), null);
  assert.equal(readProfileSaved({ salvo: "<script>" }), null);
  assert.deepEqual(readCaseStudy({}), { editing: false, saved: false, concluded: false, missingAee: false });
  assert.equal(readRecoveryCodeUsed({ aviso: ["recuperacao", "x"] }), true);
  assert.equal(readPlanNotice({ aviso: "outro" }), null);
  assert.equal(readPlanNotice({}), null);
  assert.equal(readAssessmentSuggestion({ sugestao: "<script>" }), null);
  assert.equal(readAssessmentSuggestion({}), null);
});

test("registro corrigido ou excluído: volta ao histórico com o aviso, e o corrigido leva até o registro", () => {
  assert.equal(diaryEditHref("e1", "r7"), "/estudantes/e1/diario/r7");
  const fixed = parse(diaryNoticeHref("e1", "corrigido", "r7"));
  assert.deepEqual([fixed.path, fixed.hash], ["/estudantes/e1/diario", "#registro-r7"]);
  assert.deepEqual(readDiaryNotice(fixed.query), { notice: "corrigido", entry: "r7" });
  const removed = parse(diaryNoticeHref("e1", "excluido"));
  assert.deepEqual([removed.path, removed.hash], ["/estudantes/e1/diario", "#historico-registros"]);
  assert.deepEqual(readDiaryNotice(removed.query), { notice: "excluido", entry: null });
  assert.equal(readDiaryNotice({ aviso: "outro" }), null);
  assert.equal(readDiaryNotice({}), null);
});

test("atividade ajustada, trocada ou usada de novo: volta à lista com o aviso, na atividade certa", () => {
  assert.equal(activityAdjustHref("e1", "a7"), "/estudantes/e1/atividades/ajustar/a7");
  for (const notice of ["ajustada", "trocada", "de-novo"]) {
    const back = parse(activityNoticeHref("e1", notice, "a7"));
    assert.deepEqual([back.path, back.hash], ["/estudantes/e1/atividades", "#atividade-a7"]);
    assert.deepEqual(readActivityNotice(back.query), { notice, activity: "a7" });
  }
  assert.equal(readActivityNotice({ aviso: "ajustada" }), null);
  assert.equal(readActivityNotice({ aviso: "outro", atividade: "a7" }), null);
});
