import test from "node:test";
import assert from "node:assert/strict";
import { censusClasses, classOf, missingClasses } from "./census-classes.ts";
import { parseEducacensoFile } from "./educacenso.ts";
import { censusFile, sampleFile } from "./educacenso.fixture.mjs";

const week = (interval) => Object.fromEntries([1, 2, 3, 4, 5].map((day) => [day, interval]));
const read = (classes) => censusClasses(parseEducacensoFile(censusFile({
  school: { code: "12345678", name: "EMEF TESTE" },
  classes: classes.map((item, index) => ({ code: `T${index}`, kind: "curricular", stage: "302", ...item })),
}).join("\r\n")).classes);

test("turmas do Censo: só as de classe comum, sem AEE, classe especial nem a distância", () => {
  assert.deepEqual(censusClasses(parseEducacensoFile(sampleFile(2025)).classes).map((item) => item.name), ["2º ANO A", "PRE II"]);
});

test("turmas do Censo: o turno sai do horário", () => {
  const shift = (interval) => read([{ name: "TURMA", days: week(interval) }])[0].shift;
  assert.equal(shift("07:00-11:00"), "manha");
  assert.equal(shift("13:00-17:00"), "tarde");
  assert.equal(shift("18:30-22:00"), "noite");
  assert.equal(shift("07:00-16:00"), "integral");
  assert.equal(read([{ name: "SEM HORARIO" }])[0].shift, null);
  assert.deepEqual(read([{ name: "" }]), []);
});

test("turmas do Censo: o ano sai do nome só quando não há dúvida", () => {
  const grade = (name) => read([{ name, days: week("07:00-11:00") }])[0].gradeYear;
  assert.equal(grade("2º ANO A"), "2º ano");
  assert.equal(grade("2 ANO B"), "2º ano");
  assert.equal(grade("PRE II"), "Pré II");
  assert.equal(grade("PRÉ I B"), "Pré I");
  assert.equal(grade("1º E 2º ANO"), null);
  assert.equal(grade("2º ANO EJA"), null);
  assert.equal(grade("TURMA GIRASSOL"), null);
});

test("turmas do Censo: nome repetido entra uma vez", () => {
  assert.deepEqual(read([{ name: "2º ANO A", days: week("07:00-11:00") }, { name: "2º ano a", days: week("13:00-17:00") }]), [{ name: "2º ANO A", gradeYear: "2º ano", shift: "manha" }]);
});

test("turmas do Censo: só entram as que a escola ainda não tem, e o estudante acha a sua", () => {
  const classes = read([{ name: "2º ANO A", days: week("07:00-11:00") }, { name: "3º ANO B" }]);
  assert.deepEqual(missingClasses(classes, [{ name: "2º Ano A" }]).map((item) => item.name), ["3º ANO B"]);
  assert.equal(classOf(classes, "2º ano a").shift, "manha");
  assert.equal(classOf(classes, "A informar"), null);
});
