import test from "node:test";
import assert from "node:assert/strict";
import { ACCOUNT_TEMPLATE, readAccountSheet } from "./account-import.ts";

const schools = [{ id: "e1", name: "EMEF Anísio Teixeira", inepCode: "21000001" }, { id: "e2", name: "EMEF Cora Coralina", inepCode: null }];
const students = [{ id: "s1", name: "Dante Ribeiro" }, { id: "s2", name: "Lívia Ribeiro" }, { id: "s3", name: "Ana Souza" }, { id: "s4", name: "Ana Souza" }];
const network = { roles: ["professor_sala", "professor_aee", "apoio", "coordenacao", "gestao", "secretaria"], schools, fixedSchoolId: null, students: [] };
const school = { roles: ["professor_sala", "professor_aee", "apoio", "familia", "terapeuta"], schools: [schools[0]], fixedSchoolId: "e1", students };
const read = (lines, context = network) => readAccountSheet(`nome;email;perfil;escola;estudantes\n${lines.join("\n")}\n`, context);
const only = (line, context) => read([line], context).rows[0];

test("contas por planilha: a Secretaria cria a equipe, com a escola pelo nome ou pelo INEP", () => {
  const { rows, problem } = read(["Marta  Lima;MARTA@Escola.com;Professor(a) do AEE;emef anisio teixeira;", "Rui Sá;rui@escola.com;direção;21000001;", "Ivo Reis;ivo@rede.com;Secretaria de Educação;;"]);
  assert.equal(problem, null);
  assert.deepEqual(rows.map((row) => row.values), [
    { name: "Marta Lima", email: "marta@escola.com", role: "professor_aee", schoolId: "e1", studentIds: [] },
    { name: "Rui Sá", email: "rui@escola.com", role: "gestao", schoolId: "e1", studentIds: [] },
    { name: "Ivo Reis", email: "ivo@rede.com", role: "secretaria", schoolId: null, studentIds: [] },
  ]);
});

test("contas por planilha: os nomes de perfil que as escolas usam", () => {
  const role = (name, context = school) => only(`Fulana Lima;f@x.com;${name};;${context === school && /fam|resp|mãe|terap/i.test(name) ? "Dante Ribeiro" : ""}`, context).values?.role ?? null;
  assert.deepEqual(["Professora", "sala comum", "AEE", "Cuidadora", "família", "Responsável", "mãe", "Terapeuta"].map((name) => role(name)),
    ["professor_sala", "professor_sala", "professor_aee", "apoio", "familia", "familia", "familia", "terapeuta"]);
});

test("contas por planilha: na escola, a coluna escola é dispensada e a família vem com o estudante", () => {
  const row = only("Rosa Ribeiro;rosa@x.com;família;;Dante Ribeiro / livia ribeiro", school);
  assert.deepEqual(row.values, { name: "Rosa Ribeiro", email: "rosa@x.com", role: "familia", schoolId: null, studentIds: ["s1", "s2"] });
  assert.equal(only("Beto Lima;beto@x.com;apoio;;", school).values.schoolId, "e1");
});

test("contas por planilha: a secretária da escola não vira Secretaria de Educação", () => {
  const row = only("Ana Lima;ana@x.com;Secretária;21000001;");
  assert.equal(row.values, null);
  assert.match(row.errors.join(), /perfil "Secretária"/);
});

test("contas por planilha: cada problema diz o que corrigir", () => {
  const error = (line, context) => { const row = only(line, context); assert.equal(row.values, null); return row.errors.join(); };
  assert.match(error("X;marta@escola.com;AEE;21000001;"), /nome em branco ou curto demais/);
  assert.match(error("Marta Lima;marta.escola;AEE;21000001;"), /e-mail/);
  assert.match(error("Marta Lima;marta@escola.com;mágico;21000001;"), /perfil "mágico"/);
  assert.match(error("Marta Lima;marta@escola.com;família;21000001;"), /não cria contas de Família/);
  assert.match(error("Marta Lima;marta@escola.com;AEE;;"), /escola em branco/);
  assert.match(error("Marta Lima;marta@escola.com;coordenação;;"), /escola em branco/);
  assert.match(error("Marta Lima;marta@escola.com;AEE;EMEF Outra;"), /escola "EMEF Outra"/);
  assert.match(error("Rosa;rosa@x.com;família;;", school), /estudante em branco/);
  assert.match(error("Rosa;rosa@x.com;família;;Zé Ninguém", school), /"Zé Ninguém" não está/);
  assert.match(error("Rosa;rosa@x.com;família;;Ana Souza", school), /mais de um estudante/);
});

test("contas por planilha: e-mail repetido na planilha fica de fora", () => {
  const { rows } = read(["Marta Lima;m@x.com;AEE;21000001;", "Marta Lima;M@x.com;apoio;21000001;"]);
  assert.match(rows[1].errors.join(), /repetido na planilha \(linha 2\)/);
});

test("contas por planilha: o modelo tem as colunas e o exemplo não entra", () => {
  const { rows, problem } = readAccountSheet(ACCOUNT_TEMPLATE, network);
  assert.equal(problem, null);
  assert.ok(rows.length && rows.every((row) => row.values === null && /exemplo/.test(row.errors.join())));
});
