import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEducacensoFile, specialEdPersons } from "./educacenso.ts";
import { sampleFile } from "./educacenso.fixture.mjs";
import { buildSyncPlan, censusCounts, inepChanges, networkAeeEstimate, regularOnlyIds, schoolFundebNote, schoolNameNote, cleanMonitorConfig, fundebComparison, monitorState, nextRun, sumCounts, toSnapshot, verifyCoverage } from "./census-core.ts";
import { stageFromAge } from "./student-record.ts";

const now = new Date("2026-10-22T15:00:00Z");
const SAMPLE = sampleFile();
const persons = specialEdPersons(parseEducacensoFile(SAMPLE));
const students = [
  { id: "s1", name: "Dante Ribeiro", birthDate: "2019-03-12", inepId: null, cpf: null },
  { id: "s2", name: "Lívia Martins", birthDate: "2018-01-10", inepId: null, cpf: null },
  { id: "s3", name: "Só no AEE", birthDate: "2018-02-01", inepId: null, cpf: null },
  { id: "s4", name: "Só no AEE", birthDate: "2017-05-05", inepId: null, cpf: null },
];

test("etapa estimada pela idade em 31 de março", () => {
  assert.equal(stageFromAge("2021-03-31", now), "educacao_infantil");
  assert.equal(stageFromAge("2020-03-31", now), "anos_iniciais");
  assert.equal(stageFromAge("2020-04-01", now), "educacao_infantil");
  assert.equal(stageFromAge("2012-01-01", now), "anos_finais");
  assert.equal(stageFromAge("2000-01-01", now), "eja");
});

test("plano: atualiza quem já está, cria quem falta, pede revisão de homônimos", () => {
  const plan = buildSyncPlan(persons, students, { now });
  const byName = Object.fromEntries(plan.items.map((item) => [item.censusName, item]));
  assert.equal(byName["DANTE RIBEIRO"].action, "update");
  assert.equal(byName["DANTE RIBEIRO"].matchedBy, "nome_nascimento");
  assert.deepEqual(byName["DANTE RIBEIRO"].diffs.map((diff) => diff.field), ["inepId", "cpf"]);
  assert.equal(byName["NOVA ALUNA DA SILVA"].action, "create");
  assert.deepEqual(byName["NOVA ALUNA DA SILVA"].create, { name: "Nova Aluna da Silva", birthDate: "2018-06-05", inepId: "999888777666", cpf: null, className: "A informar", stage: "anos_iniciais" });
  assert.match(byName["NOVA ALUNA DA SILVA"].warnings.join(" "), /Dupla matrícula não confirmada/);
  assert.deepEqual([byName["MENINO DA PRE"].create.stage, byName["MENINO DA PRE"].create.className], ["educacao_infantil", "PRE II"]);
  assert.equal(byName["SO NO AEE"].action, "review");
  assert.equal(byName["SO NO AEE"].candidates.length, 2);
  assert.deepEqual(plan.missing, [{ id: "s2", name: "Lívia Martins" }, { id: "s3", name: "Só no AEE" }, { id: "s4", name: "Só no AEE" }]);
  assert.equal(plan.totals.doublePending, 5);
});

test("plano: decisões da revisão e transferência de outra escola", () => {
  const plan = buildSyncPlan(persons, students, { now, decisions: [
    { personKey: "111222333444", decision: "link", studentId: "s3" },
    { personKey: "999888777666", decision: "ignore", reason: "Transferida em setembro" },
  ] });
  const linked = plan.items.find((item) => item.key === "111222333444");
  assert.equal(linked.matchedBy, "manual");
  assert.equal(linked.studentId, "s3");
  assert.deepEqual(plan.ignored, [{ key: "999888777666", censusName: "NOVA ALUNA DA SILVA", reason: "Transferida em setembro" }]);
  assert.deepEqual(plan.missing, [{ id: "s2", name: "Lívia Martins" }, { id: "s4", name: "Só no AEE" }]);
  const elsewhere = buildSyncPlan(persons, [], { now, elsewhere: (keys) => keys.includes("inep:999888777666") });
  const moved = elsewhere.items.find((item) => item.key === "999888777666");
  assert.equal(moved.action, "review");
  assert.equal(moved.elsewhere, true);
  const forced = buildSyncPlan(persons, [], { now, decisions: [{ personKey: "999888777666", decision: "create" }], elsewhere: () => true });
  assert.equal(forced.items.find((item) => item.key === "999888777666").action, "create");
});

test("verificação: dupla matrícula, sem AEE, sem classe comum, sem marcação e ausente", () => {
  const snapshot = toSnapshot(persons);
  const team = [
    { id: "a", name: "Dante Ribeiro", birthDate: "2019-03-12", inepId: "123456789012", cpf: null },
    { id: "b", name: "Nova Aluna da Silva", birthDate: "2018-06-05", inepId: null, cpf: null },
    { id: "c", name: "Aluno Sem Deficiencia", birthDate: "2017-01-01", inepId: null, cpf: "55544433322" },
    { id: "d", name: "Ninguém", birthDate: "2017-01-01", inepId: null, cpf: null },
  ];
  const coverage = verifyCoverage(team, snapshot, new Set(regularOnlyIds(team, parseEducacensoFile(SAMPLE).persons)));
  assert.deepEqual(coverage.rows.map((row) => row.status), ["dupla", "sem_comum", "sem_marcacao", "ausente"]);
  assert.equal(coverage.confirmed, 1);
  assert.equal(coverage.pending, 3);
  assert.equal(coverage.percent, 25);
  const special = { ...snapshot[0], key: "x", name: "SEM AEE", inepId: "777", aee: false };
  assert.equal(verifyCoverage([{ id: "f", name: "Sem Aee", birthDate: "", inepId: "777", cpf: null }], [special]).rows[0].status, "sem_aee");
});

test("contagens do arquivo, por etapa, e comparação com o FNDE", () => {
  const counts = censusCounts(toSnapshot(persons));
  assert.deepEqual(counts, { especial: 7, aee: 7, dupla: 2, aeeSemComum: 5, especialSemAee: 0, duplaByStage: { 301: 1, 302: 1 } });
  assert.deepEqual(sumCounts([counts, counts]).duplaByStage, { 301: 2, 302: 2 });
  assert.equal(sumCounts([counts, counts]).dupla, 4);
  assert.match(fundebComparison(1, null).text, /Informe as matrículas/);
  assert.equal(fundebComparison(136, 136).difference, 0);
  assert.match(fundebComparison(150, 136).text, /indicam 14 matrículas de AEE a mais.*não comprova perda/);
  assert.match(fundebComparison(130, 136).text, /O FNDE considerou 6 matrículas/);
});

test("alertas do vínculo: sem tipo de AEE, horário coincidente, vínculos demais, AEE repetido e classe comum a distância", () => {
  const warnings = Object.fromEntries(buildSyncPlan(persons, [], { now }).items.map((item) => [item.censusName, item.warnings.join(" ")]));
  assert.match(warnings["SO NO AEE"], /sem tipo de atendimento.*recusa o arquivo/);
  assert.match(warnings["MENINO DA PRE"], /Horário do AEE coincide com o da classe comum/);
  assert.match(warnings["MENINO DA PRE"], /o Fundeb conta um só/);
  assert.match(warnings["ALUNO A DISTANCIA"], /semipresencial ou a distância/);
  assert.match(warnings["ALUNO DE MUITOS VINCULOS"], /Mais de 4 vínculos/);
  const snapshot = toSnapshot(persons);
  const asStudent = (person) => ({ id: person.name, name: person.name, birthDate: person.birthDate, inepId: person.inepId || null, cpf: person.cpf || null });
  const issues = Object.fromEntries(verifyCoverage(snapshot.map(asStudent), snapshot).rows.map((row) => [row.id, row.issues]));
  assert.deepEqual(issues["SO NO AEE"], ["sem_tipo_aee"]);
  assert.deepEqual(issues["MENINO DA PRE"], ["horario_coincidente", "aee_duplicado"]);
  assert.deepEqual(issues["ALUNO A DISTANCIA"], ["comum_nao_presencial"]);
  assert.deepEqual(issues["ALUNO DE MUITOS VINCULOS"], ["vinculos_demais", "aee_duplicado"]);
  assert.deepEqual(issues["DANTE RIBEIRO"], []);
  const plain = { key: "x", name: "X", inepId: "1", cpf: "", birthDate: "", special: true, aee: true, regular: true, stage: "302" };
  assert.deepEqual(verifyCoverage([asStudent(plain)], [plain]).rows[0].issues, []);
});

test("verificação: classe comum em outra escola da rede e vínculo bloqueado não confirmam por engano", () => {
  const snapshot = toSnapshot(persons);
  const team = [
    { id: "n", name: "Nova Aluna da Silva", birthDate: "2018-06-05", inepId: "999888777666", cpf: null },
    { id: "s", name: "So no AEE", birthDate: "", inepId: "111222333444", cpf: null },
  ];
  const elsewhere = (keys) => (keys.includes("inep:999888777666") ? "EMEF Outra" : null);
  const coverage = verifyCoverage(team, snapshot, new Set(), elsewhere);
  assert.deepEqual(coverage.rows.map((row) => [row.status, row.regularAt ?? null]), [["dupla", "EMEF Outra"], ["sem_comum", null]]);
  assert.equal(coverage.confirmed, 1);
  const blocked = verifyCoverage([{ id: "p", name: "Aluno de Muitos Vinculos", birthDate: "2016-04-04", inepId: null, cpf: null }], snapshot.map((person) => ({ ...person, regular: true })));
  assert.equal(blocked.rows[0].status, "dupla");
  assert.equal(blocked.confirmed, 0); // mais de 4 vínculos: o Educacenso não importa a pessoa
});

test("Fundeb: dependência da escola e estimativa do AEE considerado na rede", () => {
  assert.equal(schoolFundebNote({ dependency: "municipal", privateCategory: "", municipalPartnership: false }).tone, "ok");
  assert.match(schoolFundebNote({ dependency: "estadual", privateCategory: "", municipalPartnership: false }).text, /conta para a rede estadual/);
  assert.equal(schoolFundebNote({ dependency: "federal", privateCategory: "", municipalPartnership: false }).tone, "fora");
  assert.match(schoolFundebNote({ dependency: "privada", privateCategory: "4", municipalPartnership: true }).text, /exclusivamente em educação especial/);
  assert.equal(schoolFundebNote({ dependency: "privada", privateCategory: "1", municipalPartnership: false }).tone, "fora");
  assert.match(schoolFundebNote({ dependency: "", privateCategory: "", municipalPartnership: false }).text, /não informa a dependência/);

  const municipal = { dependency: "municipal", privateCategory: "", municipalPartnership: false };
  const school = toSnapshot(persons);
  const other = [
    { key: "a", name: "NOVA ALUNA DA SILVA", inepId: "999888777666", cpf: "", birthDate: "2018-06-05", special: true, aee: false, regular: true, stage: "302" },
    { key: "b", name: "DANTE RIBEIRO", inepId: "123456789012", cpf: "", birthDate: "2019-03-12", special: true, aee: true, regular: false, stage: "", aeeLinks: 1, aeeNoService: 0, activityLinks: 1 },
  ];
  const state = [{ key: "c", name: "ESTUDANTE DO ESTADO", inepId: "777777777777", cpf: "", birthDate: "2010-01-01", special: true, aee: true, regular: true, stage: "304", aeeLinks: 1, aeeNoService: 0, activityLinks: 1 }];
  const estimate = networkAeeEstimate([
    { id: "1", name: "EMEF Paulo Freire", info: municipal, persons: school },
    { id: "2", name: "EMEF Outra", info: municipal, persons: other },
    { id: "3", name: "Escola estadual", info: { ...municipal, dependency: "estadual" }, persons: state },
  ]);
  assert.deepEqual(estimate, { considered: 3, byStage: { 301: 1, 302: 2 }, notVerifiable: 2, blocked: 2, repeated: 1, otherNetwork: 1, partner: 0 });
  assert.equal(networkAeeEstimate([
    { id: "1", name: "EMEF Paulo Freire", info: municipal, persons: school },
    { id: "2", name: "EMEF Outra", info: municipal, persons: other },
  ], "2").considered, 1);
});

test("janela do Censo: duas verificações por dia, no horário de Brasília", () => {
  const config = { enabled: true, periodStart: "2026-10-20", periodEnd: "2026-10-23", times: ["16:00", "08:00"] };
  assert.equal(nextRun(config, now).toISOString(), "2026-10-22T19:00:00.000Z");
  assert.equal(nextRun(config, new Date("2026-10-22T20:00:00Z")).toISOString(), "2026-10-23T11:00:00.000Z");
  assert.equal(nextRun(config, new Date("2026-10-23T20:00:00Z")), null);
  assert.equal(monitorState(config, now, null).status, "ativo");
  assert.equal(monitorState({ ...config, periodStart: "2027-05-26", periodEnd: "2027-08-31" }, now, null).status, "aguardando");
  assert.equal(monitorState({ ...config, periodStart: "2026-05-27", periodEnd: "2026-08-31" }, now, null).status, "fora");
  assert.equal(monitorState({ ...config, enabled: false }, now, null).status, "desligado");
  assert.match(monitorState(config, now, null).text, /Próxima verificação: 22\/10\/2026 às 16:00/);
});

test("configuração da janela: datas e horários válidos", () => {
  assert.deepEqual(cleanMonitorConfig({ enabled: true, periodStart: "2027-05-26", periodEnd: "2027-08-31", times: ["16:00", "08:00", "08:00"] }), { enabled: true, periodStart: "2027-05-26", periodEnd: "2027-08-31", times: ["08:00", "16:00"] });
  assert.throws(() => cleanMonitorConfig({ enabled: true, periodStart: "2027-08-31", periodEnd: "2027-05-26", times: ["08:00"] }), /fim da janela vem antes/);
  assert.throws(() => cleanMonitorConfig({ enabled: true, periodStart: "2027-05-26", periodEnd: "2027-08-31", times: ["25:00"] }), /de 1 a 4 horários/);
  assert.throws(() => cleanMonitorConfig({ enabled: true, periodStart: "2027-02-30", periodEnd: "2027-08-31", times: ["08:00"] }), /datas/);
});

const noteFor = (fileName, schoolName, inepCode = null) => schoolNameNote({ name: fileName, code: "21000001" }, { name: schoolName, inepCode });

test("nome da escola no arquivo: igual, com outra grafia ou com a sigla por extenso, não avisa", () => {
  assert.equal(noteFor("ESCOLA MUNICIPAL JOAO DE BARRO", "Escola Municipal João de Barro"), null);
  assert.equal(noteFor("EMEF PROFª ANITA GARIBALDI", "E.M. Professora Anita Garibaldi"), null);
  assert.equal(noteFor("U I STA TEREZINHA", "Unidade Integrada Santa Terezinha"), null);
});

test("nome da escola no arquivo: outra escola avisa antes de o código INEP ficar ligado ao destino", () => {
  const note = noteFor("ESCOLA MUNICIPAL SAO JOSE DE RIBAMAR", "Escola Municipal São José");
  assert.equal(note.tone, "warn");
  assert.match(note.text, /ESCOLA MUNICIPAL SAO JOSE DE RIBAMAR/);
  assert.match(note.text, /Escola Municipal São José/);
  assert.match(note.text, /21000001/);
  assert.equal(noteFor("ESCOLA MUNICIPAL 12", "Escola Municipal 13").tone, "warn");
  assert.equal(noteFor("ESCOLA MUNICIPAL", "Creche Municipal").tone, "warn");
});

test("nome da escola no arquivo: com o código INEP já conferido, é só informação", () => {
  assert.equal(noteFor("EM SAO JOSE DE RIBAMAR", "Escola Municipal São José", "21000001").tone, "info");
});

const roster = [
  { id: "a", name: "Ana", inepId: null },
  { id: "b", name: "Bia", inepId: "222222222222" },
  { id: "c", name: "Caio", inepId: "333333333333" },
];
const changesFor = (values) => inepChanges(roster, new Map(Object.entries(values)));

test("IDs INEP em lote: só o que mudou, sem pontuação; vazio apaga", () => {
  assert.deepEqual(changesFor({ a: "1111.1111.1111", b: "222222222222", c: "" }), { changes: [{ id: "a", inepId: "111111111111" }, { id: "c", inepId: null }], problems: [] });
  assert.deepEqual(changesFor({ a: "  " }), { changes: [], problems: [] });
});

test("IDs INEP em lote: aponta o campo de cada número errado", () => {
  const { problems } = changesFor({ a: "123", b: "abc" });
  assert.deepEqual(problems.map((problem) => problem.field), ["inep-a", "inep-b"]);
  assert.match(problems[0].message, /Ana.*12 números/);
});

test("IDs INEP em lote: o mesmo número em dois estudantes não passa; a troca entre eles, sim", () => {
  const repeated = changesFor({ a: "222222222222" });
  assert.deepEqual(repeated.problems.map((problem) => problem.field), ["inep-a"]);
  assert.match(repeated.problems[0].message, /Bia/);
  const swapped = changesFor({ b: "333333333333", c: "222222222222" });
  assert.deepEqual(swapped.problems, []);
  assert.equal(swapped.changes.length, 2);
});

test("IDs INEP em lote: quem não é da escola fica de fora, e repetição antiga não trava o resto", () => {
  assert.deepEqual(changesFor({ z: "999999999999" }), { changes: [], problems: [] });
  const old = inepChanges([...roster, { id: "d", name: "Davi", inepId: "222222222222" }], new Map([["a", "111111111111"], ["b", "222222222222"]]));
  assert.deepEqual(old, { changes: [{ id: "a", inepId: "111111111111" }], problems: [] });
});
