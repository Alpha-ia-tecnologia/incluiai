import test from "node:test";
import assert from "node:assert/strict";
import { SCHOOL_TEMPLATE, readSchoolSheet } from "./school-import.ts";

test("escolas por planilha: nome, região e código INEP, com as colunas em qualquer ordem", () => {
  const { rows, problem } = readSchoolSheet("Código INEP;Escola;Território\n21000001;EMEF  Anísio Teixeira;Sede\n;EMEF Cora Coralina;Zona rural\n");
  assert.equal(problem, null);
  assert.deepEqual(rows.map((row) => row.values), [
    { name: "EMEF Anísio Teixeira", region: "Sede", inepCode: "21000001" },
    { name: "EMEF Cora Coralina", region: "Zona rural", inepCode: null },
  ]);
  assert.equal(rows[0].line, 2);
});

test("escolas por planilha: linha com problema diz o motivo e fica de fora", () => {
  const { rows } = readSchoolSheet("nome,regiao,inep\nX,Sede,\nEMEF Um,,123\nEMEF Dois,Sede,\nEMEF DOIS,Sede,\nEMEF Três,Sede,21000002\nEMEF Quatro,Sede,21000002\n");
  assert.deepEqual(rows.map((row) => [row.name, Boolean(row.values), row.errors.length]), [
    ["X", false, 1], ["EMEF Um", false, 2], ["EMEF Dois", true, 0], ["EMEF DOIS", false, 1], ["EMEF Três", true, 0], ["EMEF Quatro", false, 1],
  ]);
  assert.match(rows[1].errors.join(), /região em branco.*8 números/);
  assert.match(rows[3].errors[0], /repetida na planilha \(linha 4\)/);
});

test("escolas por planilha: sem as colunas, vazia ou só com o cabeçalho", () => {
  assert.match(readSchoolSheet("nome;inep\nA;1").problem, /Faltam colunas.*regiao/);
  assert.match(readSchoolSheet("").problem, /vazia/);
  assert.match(readSchoolSheet("nome;regiao\n").problem, /só tem o cabeçalho/);
});

test("o modelo tem as colunas certas e a linha de exemplo não entra", () => {
  const { rows, problem } = readSchoolSheet(SCHOOL_TEMPLATE);
  assert.equal(problem, null);
  assert.ok(rows.every((row) => row.values === null && /exemplo/.test(row.errors.join())));
});
