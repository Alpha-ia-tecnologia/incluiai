import { test } from "node:test";
import assert from "node:assert/strict";
import { CLASS_PROBLEM, classField, classKeyOf, classLessonDay, classSavedHref, classSavedText, classSheetCounts, classSheetHref, classSheetProblems, parseClassKey, readClassRows, readClassSaved } from "./class-lessons.ts";

const names = new Map([["a1", "Ana"], ["b2", "Bruno"], ["c3", "Caio"]]);
const nameOf = (id) => names.get(id) ?? "";
const form = (values) => (name) => values[name] ?? null;

test("a turma é a escola com o nome da turma, e o endereço da folha da turma a leva", () => {
  const key = classKeyOf({ schoolId: "esc1", className: "2º ano B" });
  assert.equal(key, "esc1|2º ano B");
  assert.deepEqual(parseClassKey(key), { schoolId: "esc1", className: "2º ano B" });
  assert.deepEqual(parseClassKey("esc1|Turma|com barra"), { schoolId: "esc1", className: "Turma|com barra" });
  assert.equal(parseClassKey("sem-turma"), null);
  assert.equal(parseClassKey("|2º ano B"), null);
  assert.equal(classSheetHref(key), "/estudantes/registrar-turma?turma=esc1%7C2%C2%BA+ano+B");
});

test("cada estudante é uma linha: faltou, objetivo e os 3 toques", () => {
  const rows = readClassRows(["a1", "b2"], form({
    "objetivo-a1": "obj1", "participacao-a1": "total", "apoio-a1": "2", "resultado-a1": "sim",
    "faltou-b2": "1", "motivo-b2": "  Consulta médica ",
  }));
  assert.deepEqual(rows, [
    { studentId: "a1", absent: false, objectiveId: "obj1", participation: "total", supportLevel: 2, criterionMet: "sim", reason: "" },
    { studentId: "b2", absent: true, objectiveId: "", participation: "", supportLevel: Number.NaN, criterionMet: "", reason: "Consulta médica" },
  ]);
  assert.equal(classField("support", "a1"), "apoio-a1");
});

test("linha sem resposta e sem Faltou: um aviso só, que leva à participação", () => {
  const rows = readClassRows(["c3"], form({}));
  assert.deepEqual(classSheetProblems(rows, nameOf, { attendance: false }), [{ field: "participacao-c3", message: CLASS_PROBLEM.untouched("Caio") }]);
  assert.equal(CLASS_PROBLEM.untouched("Caio"), "Caio: marque Faltou ou responda participação, apoio e resultado.");
});

test("linha pela metade: um aviso para cada toque que falta, com o nome", () => {
  const rows = readClassRows(["a1"], form({ "participacao-a1": "parcial" }));
  assert.deepEqual(classSheetProblems(rows, nameOf, { attendance: false }), [
    { field: "apoio-a1", message: "Ana: falta o apoio." },
    { field: "resultado-a1", message: "Ana: falta o resultado." },
  ]);
});

test("faltou: na sala comum basta o toque; no AEE, a falta precisa do motivo", () => {
  const rows = readClassRows(["b2"], form({ "faltou-b2": "1" }));
  assert.deepEqual(classSheetProblems(rows, nameOf, { attendance: false }), []);
  assert.deepEqual(classSheetProblems(rows, nameOf, { attendance: true }), [{ field: "motivo-b2", message: "Bruno: diga o motivo da falta." }]);
});

test("o resultado diz quantas aulas e quantas faltas", () => {
  const rows = readClassRows(["a1", "b2", "c3"], form({
    "participacao-a1": "total", "apoio-a1": "2", "resultado-a1": "sim",
    "faltou-b2": "1",
    "participacao-c3": "recusou", "apoio-c3": "5", "resultado-c3": "nao",
  }));
  assert.deepEqual(classSheetCounts(rows), { lessons: 2, absent: 1 });
  // No AEE, a falta vai para a frequência; na sala comum, só se diz que o estudante faltou.
  assert.equal(classSavedText({ lessons: 2, absent: 1, attendance: true }), "Aula da turma salva: 2 aulas registradas e 1 falta na frequência do AEE.");
  assert.equal(classSavedText({ lessons: 2, absent: 3, attendance: false }), "Aula da turma salva: 2 aulas registradas; 3 estudantes faltaram.");
  assert.equal(classSavedText({ lessons: 1, absent: 0, attendance: false }), "Aula da turma salva: 1 aula registrada.");
  assert.equal(classSavedText({ lessons: 0, absent: 1, attendance: false }), "Nenhuma aula registrada: 1 estudante faltou.");
});

test("o dia da aula da turma: hoje, ontem ou o dia escolhido", () => {
  const now = new Date("2026-12-06T15:00:00Z");
  assert.equal(classLessonDay("hoje", "", now), "2026-12-06");
  assert.equal(classLessonDay("ontem", "", now), "2026-12-05");
  assert.equal(classLessonDay("outro", "2026-11-20", now), "2026-11-20");
  assert.equal(classLessonDay("outro", "", now), "");
  assert.equal(classLessonDay("", "", now), "2026-12-06");
});

test("depois de salvar, a folha volta com o aviso de quantas aulas e faltas", () => {
  const href = classSavedHref("esc1|Turma B", { lessons: 4, absent: 1, attendance: true });
  assert.equal(href, "/estudantes/registrar-turma?turma=esc1%7CTurma+B&salvo=4-1-aee");
  assert.deepEqual(readClassSaved({ salvo: "4-1-aee" }), { lessons: 4, absent: 1, attendance: true });
  assert.deepEqual(readClassSaved({ salvo: "4-0" }), { lessons: 4, absent: 0, attendance: false });
  assert.equal(readClassSaved({ salvo: "x" }), null);
  assert.equal(readClassSaved({}), null);
});
