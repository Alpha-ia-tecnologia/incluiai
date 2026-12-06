import { test } from "node:test";
import assert from "node:assert/strict";
import { ADOPTION_RECENT_DAYS, NO_SCHOOL_LABEL, adoptionBySchool } from "./adoption.ts";

const NOW = new Date("2026-12-06T12:00:00-03:00");
const daysAgo = (days) => new Date(NOW.getTime() - days * 86_400_000);
const SCHOOLS = [{ id: "a", name: "EM Ana" }, { id: "b", name: "EM Bento" }, { id: "c", name: "EM Clara" }];
const STUDENT_SCHOOL = new Map([["s1", "a"], ["s2", "a"], ["s3", "b"]]);
const account = (role, { schoolId = null, studentIds = [], lastLoginAt = null } = {}) => ({ role, schoolId, studentIds, lastLoginAt });
const row = (result, key) => result.rows.find((item) => item.key === key);

test("adesão: cada escola conta as contas da equipe e as das famílias e terapeutas dos seus estudantes", () => {
  const result = adoptionBySchool({
    accounts: [
      account("professor_aee", { schoolId: "a", lastLoginAt: daysAgo(2) }),
      account("coordenacao", { schoolId: "a" }),
      account("familia", { studentIds: ["s1"], lastLoginAt: daysAgo(40) }),
      account("familia", { studentIds: ["s2"] }),
      account("terapeuta", { studentIds: ["s1"], lastLoginAt: daysAgo(1) }),
      account("professor_sala", { schoolId: "b", lastLoginAt: daysAgo(10) }),
    ],
    schools: SCHOOLS,
    studentSchool: STUDENT_SCHOOL,
    now: NOW,
  });
  assert.deepEqual(row(result, "a"), { key: "a", label: "EM Ana", accounts: 5, recent: 2, neverEntered: 2, families: 2, familiesEntered: 1 });
  assert.deepEqual(row(result, "b"), { key: "b", label: "EM Bento", accounts: 1, recent: 1, neverEntered: 0, families: 0, familiesEntered: 0 });
});

test("adesão: escola sem nenhuma conta aparece zerada, porque é ela que mais pede atenção", () => {
  const result = adoptionBySchool({ accounts: [account("gestao", { schoolId: "a" })], schools: SCHOOLS, studentSchool: STUDENT_SCHOOL, now: NOW });
  assert.deepEqual(result.rows.map((item) => item.key), ["a", "b", "c"]);
  assert.deepEqual(row(result, "c"), { key: "c", label: "EM Clara", accounts: 0, recent: 0, neverEntered: 0, families: 0, familiesEntered: 0 });
});

test("adesão: família com filhos em duas escolas aparece nas duas, mas o total a conta uma vez", () => {
  const result = adoptionBySchool({
    accounts: [account("familia", { studentIds: ["s1", "s3"], lastLoginAt: daysAgo(3) })],
    schools: SCHOOLS,
    studentSchool: STUDENT_SCHOOL,
    now: NOW,
  });
  assert.equal(row(result, "a").families, 1);
  assert.equal(row(result, "b").families, 1);
  assert.deepEqual(result.total, { key: "total", label: "Toda a rede", accounts: 1, recent: 1, neverEntered: 0, families: 1, familiesEntered: 1 });
});

test("adesão: contas sem escola (a Secretaria, a família de quem saiu) ficam numa linha própria e entram no total", () => {
  const result = adoptionBySchool({
    accounts: [account("secretaria", { lastLoginAt: daysAgo(5) }), account("familia", { studentIds: ["inativo"] })],
    schools: SCHOOLS,
    studentSchool: STUDENT_SCHOOL,
    now: NOW,
  });
  assert.deepEqual(result.rows.at(-1), { key: "", label: NO_SCHOOL_LABEL, accounts: 2, recent: 1, neverEntered: 1, families: 1, familiesEntered: 0 });
  assert.equal(result.total.accounts, 2);
  const withoutStray = adoptionBySchool({ accounts: [account("gestao", { schoolId: "a" })], schools: SCHOOLS, studentSchool: STUDENT_SCHOOL, now: NOW });
  assert.equal(withoutStray.rows.some((item) => item.key === ""), false);
});

test(`adesão: "entrou nos últimos ${ADOPTION_RECENT_DAYS} dias" inclui o próprio dia limite`, () => {
  const result = adoptionBySchool({
    accounts: [
      account("professor_aee", { schoolId: "a", lastLoginAt: daysAgo(ADOPTION_RECENT_DAYS) }),
      account("professor_aee", { schoolId: "a", lastLoginAt: daysAgo(ADOPTION_RECENT_DAYS + 1) }),
    ],
    schools: SCHOOLS,
    studentSchool: STUDENT_SCHOOL,
    now: NOW,
  });
  assert.equal(ADOPTION_RECENT_DAYS, 30);
  assert.equal(row(result, "a").recent, 1);
  assert.equal(row(result, "a").neverEntered, 0);
});
