import test from "node:test";
import assert from "node:assert/strict";
import { csvText } from "./csv.ts";
import { demandRows } from "./demands.ts";
import { accessTables, adoptionTables, censusTables, demandTables, scoreTable, whereTable } from "./panel-tables.ts";

test("planilha: ponto e vírgula, aspas quando preciso e nada que a planilha leia como fórmula", () => {
  assert.equal(csvText([["a", 1], ["x;y", 'diz "oi"']]), '﻿a;1\r\n"x;y";"diz ""oi"""\r\n');
  assert.equal(csvText([["=SOMA(A1)", "+2", "-x", "@y", -3]]), "﻿'=SOMA(A1);'+2;'-x;'@y;-3\r\n");
});

test("relatório: o placar com a comparação, e sem ela quando não há início", () => {
  const now = { censo: 3, estudo: 2, plano: 4, registro: 1 };
  const table = scoreTable({ now, before: { censo: 1, estudo: 2, plano: 5, registro: 1 }, since: new Date("2026-01-01T12:00:00-03:00") }, 10);
  assert.deepEqual(table.columns, ["Indicador", "Estudantes", "Total", "Em 01/01/2026", "Diferença"]);
  assert.deepEqual(table.rows[0], ["Prontos para o Censo", 3, 10, 1, 2]);
  assert.deepEqual(scoreTable({ now, before: null, since: null }, 10).columns, ["Indicador", "Estudantes", "Total"]);
});

test("relatório: onde agir, por escola ou por turma", () => {
  const row = { key: "e1", label: "EMEF Um", detail: "2º ano", students: 5, study: 3, plan: 2, recent: 1, withAlerts: 2, byKind: [] };
  assert.deepEqual(whereTable([row], "escola").rows, [["EMEF Um", 5, 3, 2, 1, 2]]);
  assert.deepEqual(whereTable([row], "turma").columns[0], "Turma");
  assert.deepEqual(whereTable([row], "turma").rows[0][0], "EMEF Um (2º ano)");
});

const student = (id, school, recursos) => ({ id, name: `Nome ${id}`, school, supportProfessional: false, study: { recursos }, plan: null });
const UM = { id: "e1", name: "EMEF Um", region: "Sede" };
const DOIS = { id: "e2", name: "EMEF Dois", region: "Zona rural" };

test("relatório: demandas sem nomes; a rede com os números pequenos protegidos", () => {
  const rows = demandRows([...Array.from({ length: 6 }, (_, index) => student(`a${index}`, UM, "Profissional de apoio")), student("b", DOIS, "Profissional de apoio; Transporte acessível")]);
  const [total, schools] = demandTables(rows, { exact: false, bySchool: true });
  assert.deepEqual(total.rows, [["Profissional de apoio", "7", "0", "7"], ["Transporte acessível", "menos de 5", "—", "—"]]);
  assert.deepEqual(schools.columns, ["Território", "Escola", "Profissional de apoio", "Transporte acessível"]);
  assert.deepEqual(schools.rows, [["Sede", "EMEF Um", "—", "0"], ["Zona rural", "EMEF Dois", "menos de 5", "menos de 5"]]);
  assert.deepEqual([total.texts, schools.texts], [undefined, 2], "território e escola são texto: ficam à esquerda");
  assert.ok(!JSON.stringify([total, schools]).includes("Nome"));
  const exact = demandTables(rows, { exact: true, bySchool: false });
  assert.deepEqual([exact.length, exact[0].rows[1]], [1, ["Transporte acessível", "1", "—", "—"]]);
});

test("relatório: acesso e permanência, uso e Censo", () => {
  const permanence = {
    attendance: [{ schoolId: "e1", school: "EMEF Um", held: 3, absences: 1, cancelled: 0, rate: 75 }, { schoolId: "e2", school: "EMEF Dois", held: 0, absences: 0, cancelled: 0, rate: null }],
    first: { entered: 2, session: { median: 7.5, counted: 2, waiting: 0 }, plan: { median: null, counted: 0, waiting: 2 } },
    reviews: { total: 3, onTime: 2, overdue: 1 },
    movements: { transfers: 1, returns: 0, exits: 6, byReason: [{ label: "Parou de frequentar", value: 6 }] },
  };
  const [numbers, attendance, moves] = accessTables(permanence, { exact: false, bySchool: true });
  assert.deepEqual(numbers.rows, [["Frequência no AEE", "75%"], ["Do cadastro ao 1º atendimento (mediana)", "7,5 dias"], ["Do cadastro ao plano (mediana)", "—"], ["Revisões do plano no prazo", "2 de 3"], ["Planos com a revisão vencida hoje", "menos de 5"]]);
  assert.deepEqual(attendance.rows, [["EMEF Um", "75%", 3, 1, 0], ["EMEF Dois", "—", 0, 0, 0]]);
  assert.deepEqual(moves.rows, [["Cadastros novos", "menos de 5"], ["Transferências na rede", "menos de 5"], ["Saídas", "6"], ["Retornos", "0"], ["Saída: parou de frequentar", "6"]]);
  assert.equal(accessTables(permanence, { exact: true, bySchool: false }).length, 2);

  const adoption = { rows: [{ key: "e1", label: "EMEF Um", accounts: 4, recent: 2, neverEntered: 1, families: 2, familiesEntered: 1 }], total: null };
  assert.deepEqual(adoptionTables(adoption)[0].rows, [["EMEF Um", 4, 2, 1, 2, 1]]);
  assert.deepEqual(adoptionTables(null), []);

  const census = { schools: [{ name: "EMEF Um", platformAee: 8, referenced: 6, importedAt: null, coverage: null }], totals: { especial: 5, aee: 4, dupla: 3 }, withFile: 1, estimate: { considered: 3 } };
  const [summary, bySchool] = censusTables(census, { fnde: 136, fndeYear: 2026 });
  assert.deepEqual(summary.rows, [["Escolas com arquivo do Censo aplicado", "1 de 1"], ["Educação especial no arquivo", 5], ["AEE no arquivo", 4], ["Dupla matrícula no arquivo", 3], ["AEE que o FNDE deve considerar (estimativa)", 3], ["AEE que o FNDE considerou em 2026", 136]]);
  assert.deepEqual(bySchool.rows, [["EMEF Um", 8, 6, "Sem arquivo"]]);
});
