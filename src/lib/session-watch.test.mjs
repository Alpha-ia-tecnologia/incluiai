import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_IDLE_MS, SESSION_MAX_AGE_MS, SESSION_TOUCH_MS, SESSION_WARN_MS } from "./session-times.ts";
import { SESSION_TEXT, afterContact, createSessionWatch, keepAliveDue, sessionDeadline, sessionNotice, toClientClock } from "./session-watch.ts";

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 6, 12, 0, 0);

test("os prazos da sessão: 8 horas no total, 2 sem uso, renovada a cada 5 minutos, aviso 5 minutos antes", () => {
  assert.equal(SESSION_MAX_AGE_MS, 8 * 60 * MIN);
  assert.equal(SESSION_IDLE_MS, 2 * 60 * MIN);
  assert.equal(SESSION_TOUCH_MS, 5 * MIN);
  assert.equal(SESSION_WARN_MS, 5 * MIN);
});

test("o fim da sessão é o que vier primeiro: 2 horas sem uso ou o limite de 8 horas", () => {
  assert.deepEqual(sessionDeadline({ expiresAt: T0 + 6 * 60 * MIN, lastSeenAt: T0 }), { at: T0 + 120 * MIN, kind: "ociosa" });
  assert.deepEqual(sessionDeadline({ expiresAt: T0 + 30 * MIN, lastSeenAt: T0 }), { at: T0 + 30 * MIN, kind: "limite" });
});

test("no celular lembrado, só o limite de 30 dias encerra", () => {
  assert.deepEqual(sessionDeadline({ expiresAt: T0 + 6 * 60 * MIN, lastSeenAt: T0, remembered: true }), { at: T0 + 360 * MIN, kind: "lembrada" });
  assert.deepEqual(sessionNotice({ at: T0, kind: "lembrada" }, T0 - 30 * 1000), { kind: "lembrada", minutes: 1, at: T0 });
  assert.equal(SESSION_TEXT.lembrada("18:40"), "Os 30 dias deste celular terminam às 18:40. Depois, entre de novo com a senha.");
});

test("o relógio do servidor vira o do navegador, para um relógio adiantado não errar o aviso", () => {
  const server = { expiresAt: T0 + 60 * MIN, lastSeenAt: T0 - 10 * MIN, now: T0 };
  assert.deepEqual(toClientClock(server, T0 + 3 * MIN), { expiresAt: T0 + 63 * MIN, lastSeenAt: T0 - 7 * MIN, remembered: false });
  assert.equal(toClientClock({ ...server, remembered: true }, T0).remembered, true);
});

test("sem aviso longe do fim; 5 minutos antes, quanto falta; depois do fim, encerrada", () => {
  const deadline = { at: T0 + 120 * MIN, kind: "ociosa" };
  assert.equal(sessionNotice(deadline, T0 + 100 * MIN), null);
  assert.deepEqual(sessionNotice(deadline, T0 + 115 * MIN), { kind: "ociosa", minutes: 5, at: T0 + 120 * MIN });
  assert.deepEqual(sessionNotice(deadline, T0 + 117 * MIN + 1), { kind: "ociosa", minutes: 3, at: T0 + 120 * MIN });
  assert.deepEqual(sessionNotice({ at: T0, kind: "limite" }, T0 - 30 * 1000), { kind: "limite", minutes: 1, at: T0 });
  assert.deepEqual(sessionNotice(deadline, T0 + 120 * MIN), { kind: "encerrada", minutes: 0, at: T0 + 120 * MIN });
});

test("digitar renova a sessão no máximo a cada 5 minutos", () => {
  assert.equal(keepAliveDue(T0, T0 + 4 * MIN), false);
  assert.equal(keepAliveDue(T0, T0 + 5 * MIN), true);
});

test("abrir uma página ou salvar conta como uso: o servidor renovou há no máximo 5 minutos", () => {
  assert.equal(afterContact(T0 - 60 * MIN, T0), T0 - 5 * MIN);
  assert.equal(afterContact(T0, T0 + 2 * MIN), T0);
});

test("o aviso diz quanto falta, a hora do limite e como voltar", () => {
  assert.equal(SESSION_TEXT.ociosa(5), "Sua sessão vai terminar em 5 minutos por falta de uso.");
  assert.equal(SESSION_TEXT.ociosa(1), "Sua sessão vai terminar em 1 minuto por falta de uso.");
  assert.equal(SESSION_TEXT.limite("18:40"), "Sua sessão termina às 18:40, no limite de 8 horas seguidas. Salve o que está fazendo; depois, entre de novo para continuar daqui.");
  assert.equal(SESSION_TEXT.encerrada, "Sua sessão terminou. O que está nesta tela continua aqui.");
  assert.equal(SESSION_TEXT.continuar, "Continuar conectado");
  assert.equal(SESSION_TEXT.entrar, "Entrar de novo em outra aba");
});

// O relógio do aviso, com o tempo e as consultas ao servidor de mentira.
function harness({ lastSeenAt = T0, expiresAt = T0 + 8 * 60 * MIN } = {}) {
  const time = { now: T0 };
  const server = { lastSeenAt, expiresAt, valid: true };
  const calls = [];
  const ask = async (method) => {
    calls.push(method);
    if (!server.valid) return { estado: "encerrada", now: time.now };
    if (method === "POST") server.lastSeenAt = time.now;
    return { estado: "valida", expiresAt: server.expiresAt, lastSeenAt: server.lastSeenAt, now: time.now };
  };
  const watch = createSessionWatch({ ask, now: () => time.now });
  watch.start({ expiresAt, lastSeenAt, now: T0 });
  return { watch, time, server, calls, at: (minutes) => { time.now = T0 + minutes * MIN; } };
}

test("longe do fim, nenhum aviso e nenhuma consulta", async () => {
  const { watch, calls, at } = harness();
  at(60); await watch.tick();
  assert.equal(watch.getSnapshot(), null);
  assert.deepEqual(calls, []);
});

test("5 minutos antes do fim por falta de uso: confere com o servidor e avisa", async () => {
  const { watch, calls, at } = harness();
  at(115); await watch.tick();
  assert.deepEqual(calls, ["GET"]);
  assert.deepEqual(watch.getSnapshot(), { kind: "ociosa", minutes: 5, at: T0 + 120 * MIN });
  at(117); await watch.tick();
  assert.deepEqual(calls, ["GET"], "a mesma confirmação vale até o fim");
  assert.equal(watch.getSnapshot().minutes, 3);
});

test("outra aba manteve a sessão: o servidor diz que foi usada há pouco, e não há aviso", async () => {
  const { watch, server, calls, at } = harness();
  server.lastSeenAt = T0 + 100 * MIN;
  at(115); await watch.tick();
  assert.deepEqual(calls, ["GET"]);
  assert.equal(watch.getSnapshot(), null);
});

test("Continuar conectado renova e tira o aviso", async () => {
  const { watch, calls, at } = harness();
  at(116); await watch.tick();
  await watch.keepAlive();
  assert.deepEqual(calls, ["GET", "POST"]);
  assert.equal(watch.getSnapshot(), null);
});

test("digitar renova a sessão uma vez a cada 5 minutos, mesmo com muitas teclas", async () => {
  const { watch, calls, at } = harness();
  at(3); await watch.typing();
  assert.deepEqual(calls, []);
  at(6); await Promise.all([watch.typing(), watch.typing()]);
  assert.deepEqual(calls, ["POST"]);
  at(8); await watch.typing();
  assert.deepEqual(calls, ["POST"]);
});

test("abrir uma página ou salvar adia o aviso", async () => {
  const { watch, calls, at } = harness();
  at(100); watch.contact();
  at(115); await watch.tick();
  assert.equal(watch.getSnapshot(), null);
  assert.deepEqual(calls, []);
});

test("terminada: avisa; depois de entrar de novo em outra aba, a volta a esta aba tira o aviso", async () => {
  const { watch, server, at } = harness();
  server.valid = false;
  at(121); await watch.tick();
  assert.equal(watch.getSnapshot().kind, "encerrada");
  server.valid = true; server.lastSeenAt = T0 + 125 * MIN;
  at(126); await watch.back();
  assert.equal(watch.getSnapshot(), null);
});

test("perto do limite de 8 horas: a hora do fim, sem renovar; Entendi esconde", async () => {
  const { watch, calls, at } = harness({ lastSeenAt: T0, expiresAt: T0 + 30 * MIN });
  at(26); await watch.tick();
  assert.deepEqual(watch.getSnapshot(), { kind: "limite", minutes: 4, at: T0 + 30 * MIN });
  watch.dismiss();
  assert.equal(watch.getSnapshot(), null);
  at(27); await watch.tick();
  assert.equal(watch.getSnapshot(), null);
  assert.deepEqual(calls, ["GET"]);
});

test("depois de renovar, o aviso seguinte também confere com o servidor (outra aba pode estar em uso)", async () => {
  const { watch, server, calls, at } = harness();
  at(116); await watch.tick();
  await watch.keepAlive();
  server.lastSeenAt = T0 + 200 * MIN;
  at(116 + 115); await watch.tick();
  assert.deepEqual(calls, ["GET", "POST", "GET"]);
  assert.equal(watch.getSnapshot(), null);
});
