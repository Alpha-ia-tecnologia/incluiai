import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY_DAYS, accessPeriod, accessSince, copyUntil, guardStatus, readAnswer, readPrivacySettings, readRequest, requestDue, requestStatus, requestStatusForFamily, confirmsName } from "./privacy-core.ts";

const at = (text) => new Date(`${text}-03:00`);
const now = at("2026-12-06T10:00:00");

test("pedido: a cópia não precisa de explicação; corrigir e eliminar, sim", () => {
  assert.deepEqual(readRequest({ kind: "copia", text: "" }), { kind: "copia", text: null });
  assert.deepEqual(readRequest({ kind: "correcao", text: "  O telefone está errado. " }), { kind: "correcao", text: "O telefone está errado." });
  assert.match(readRequest({ kind: "correcao", text: "" }).error, /o que está errado/);
  assert.match(readRequest({ kind: "eliminacao", text: "tudo" }).error, /quais dados/);
  assert.match(readRequest({ kind: "outro", text: "" }).error, /Escolha/);
});

test("prazo: o dia do pedido mais os dias da rede, até o fim do dia em Brasília", () => {
  assert.deepEqual(requestDue(at("2026-12-06T23:30:00"), 15), at("2026-12-21T23:59:59"));
  assert.deepEqual(requestDue(at("2026-12-06T00:10:00"), 1), at("2026-12-07T23:59:59"));
});

test("situação do pedido: coral só depois do prazo, âmbar perto dele", () => {
  const open = (dueAt) => requestStatus({ status: "aberto", dueAt }, now);
  assert.deepEqual(open(at("2026-12-21T23:59:59")), { kind: "todo", label: "Responder até 21/12" });
  assert.deepEqual(open(at("2026-12-08T23:59:59")), { kind: "warn", label: "Vence em 2 dias" });
  assert.deepEqual(open(at("2026-12-06T23:59:59")), { kind: "warn", label: "Vence hoje" });
  assert.deepEqual(open(at("2026-12-05T23:59:59")), { kind: "late", label: "Venceu ontem" });
  assert.deepEqual(requestStatus({ status: "atendido", dueAt: now }, now), { kind: "done", label: "Atendido" });
  assert.deepEqual(requestStatus({ status: "nao_atendido", dueAt: now }, now), { kind: "off", label: "Não atendido" });
});

test("resposta: atendido ou não, sempre com a explicação que a família lê", () => {
  assert.deepEqual(readAnswer({ outcome: "atendido", text: " Telefone corrigido. " }), { status: "atendido", answer: "Telefone corrigido." });
  assert.match(readAnswer({ outcome: "nao_atendido", text: "" }).error, /Explique/);
  assert.match(readAnswer({ outcome: "", text: "Telefone corrigido." }).error, /Escolha/);
});

test("cópia: fica aberta por um tempo depois de liberada, e só ela", () => {
  const answered = { kind: "copia", status: "atendido", answeredAt: at("2026-12-01T09:00:00") };
  assert.equal(COPY_DAYS, 30);
  assert.deepEqual(copyUntil(answered, now), at("2026-12-31T23:59:59"));
  assert.equal(copyUntil(answered, at("2027-01-01T00:10:00")), null);
  assert.equal(copyUntil({ ...answered, status: "nao_atendido" }, now), null);
  assert.equal(copyUntil({ ...answered, kind: "correcao" }, now), null);
  assert.equal(copyUntil({ ...answered, status: "aberto", answeredAt: null }, now), null);
});

test("guarda: conta da saída; sem regra da rede, nada vence", () => {
  assert.equal(guardStatus(at("2020-03-10T12:00:00"), null, now), null);
  assert.deepEqual(guardStatus(at("2024-03-10T12:00:00"), 5, now), { until: "2029-03-10", over: false });
  assert.deepEqual(guardStatus(at("2021-12-06T12:00:00"), 5, now), { until: "2026-12-06", over: false });
  assert.deepEqual(guardStatus(at("2021-12-05T12:00:00"), 5, now), { until: "2026-12-05", over: true });
  assert.deepEqual(guardStatus(at("2024-02-29T12:00:00"), 5, now), { until: "2029-03-01", over: false });
  assert.equal(guardStatus(null, 5, now), null);
});

test("configuração: encarregado com um contato, prazo e guarda dentro do razoável", () => {
  const valid = { dpoName: " Ana Souza ", dpoEmail: "dpo@municipio.gov.br", dpoPhone: "", privacyNotice: "", requestDays: "15", guardYears: "" };
  assert.deepEqual(readPrivacySettings(valid), { dpoName: "Ana Souza", dpoEmail: "dpo@municipio.gov.br", dpoPhone: null, privacyNotice: null, requestDays: 15, guardYears: null });
  assert.equal(readPrivacySettings({ ...valid, guardYears: "5" }).guardYears, 5);
  const problem = (change) => { const { problems } = readPrivacySettings({ ...valid, ...change }); return problems && Object.fromEntries(problems.map(({ field, message }) => [field, message])); };
  assert.ok(problem({ dpoName: "" }).dpoName);
  assert.ok(problem({ dpoEmail: "" }).dpoEmail);
  assert.equal(problem({ dpoEmail: "", dpoPhone: "(99) 3333-1111" }), undefined);
  assert.ok(problem({ dpoEmail: "sem-arroba" }).dpoEmail);
  assert.ok(problem({ requestDays: "0" }).requestDays);
  assert.ok(problem({ requestDays: "60" }).requestDays);
  assert.ok(problem({ guardYears: "0" }).guardYears);
  assert.ok(problem({ guardYears: "1.5" }).guardYears);
});

test("eliminar pede o nome do estudante, sem exigir acento nem maiúscula", () => {
  assert.equal(confirmsName("  joao  da silva ", "João da Silva"), true);
  assert.equal(confirmsName("João", "João da Silva"), false);
  assert.equal(confirmsName("", "João da Silva"), false);
});

test("para a família, o mesmo prazo do outro lado: quando a resposta chega", () => {
  const open = (dueAt) => requestStatusForFamily({ status: "aberto", dueAt }, now);
  assert.deepEqual(open(at("2026-12-08T23:59:59")), { kind: "doing", label: "Resposta até 08/12" });
  assert.deepEqual(open(at("2026-12-05T23:59:59")), { kind: "late", label: "Resposta atrasada" });
  assert.deepEqual(requestStatusForFamily({ status: "atendido", dueAt: now }, now), { kind: "done", label: "Atendido" });
});

test("relatório de acessos: 90 dias quando o período não é conhecido; tudo, sem corte", () => {
  assert.equal(accessPeriod(undefined), "90d");
  assert.equal(accessPeriod("12m"), "12m");
  assert.equal(accessPeriod("xyz"), "90d");
  assert.deepEqual(accessSince("90d", now), at("2026-09-07T00:00:00"));
  assert.deepEqual(accessSince("12m", now), at("2025-12-06T00:00:00"));
  assert.equal(accessSince("tudo", now), null);
});
