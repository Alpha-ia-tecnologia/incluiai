import { test } from "node:test";
import assert from "node:assert/strict";
import { createAutosave } from "./autosave.ts";

// Formulário de mentira e relógio na mão: `flush` dispara o que estiver agendado.
function setup({ answers = { queixa: ["A"] }, reply } = {}) {
  const form = { fields: answers };
  const sent = [];
  let pending = null;
  const autosave = createAutosave({
    schedule: (run) => {
      pending = run;
      return () => { pending = null; };
    },
    initial: { kind: "quieto" },
  });
  autosave.start({
    read: () => form.fields,
    save: async (fields) => {
      sent.push(fields);
      return reply ? reply(fields, sent.length) : { ok: true, value: { savedAt: `2026-12-06T12:0${sent.length}:00.000Z` } };
    },
  });
  const flush = async () => {
    const run = pending;
    pending = null;
    if (run) await run();
  };
  const type = (value) => {
    form.fields = { queixa: [value] };
    autosave.changed();
  };
  return { autosave, form, sent, flush, type };
}

test("guarda o que mudou, depois da pausa, e diz a hora", async () => {
  const { autosave, sent, flush, type } = setup();
  type("AB");
  assert.equal(sent.length, 0);
  await flush();
  assert.deepEqual(sent, [{ queixa: ["AB"] }]);
  assert.deepEqual(autosave.getSnapshot(), { kind: "guardado", at: "2026-12-06T12:01:00.000Z" });
  assert.equal(autosave.leaving(), false);
});

test("o que volta a ser como estava não vai ao servidor", async () => {
  const { autosave, sent, flush, type } = setup();
  type("AB");
  type("A");
  await flush();
  assert.equal(sent.length, 0);
  assert.deepEqual(autosave.getSnapshot(), { kind: "quieto" });
  assert.equal(autosave.leaving(), false);
});

test("enviado o formulário, sair do campo (change do navegador) não recria o rascunho apagado", async () => {
  const { autosave, sent, flush, type, form } = setup();
  type("AB");
  await flush();
  form.fields = { queixa: ["ABC"] };
  autosave.submitted();
  autosave.changed();
  await flush();
  assert.equal(sent.length, 1);
  assert.equal(autosave.leaving(), false);
});

test("sair da página com algo por guardar pede confirmação", async () => {
  const { autosave, flush, type } = setup();
  type("AB");
  assert.equal(autosave.leaving(), true);
  await flush();
  assert.equal(autosave.leaving(), false);
});

test("sem internet: avisa, continua por guardar e guarda quando a conexão volta", async () => {
  let online = false;
  const { autosave, sent, flush, type } = setup({
    reply: (_fields, count) => {
      if (!online) throw new TypeError("Failed to fetch");
      return { ok: true, value: { savedAt: `2026-12-06T12:0${count}:00.000Z` } };
    },
  });
  type("AB");
  await flush();
  assert.deepEqual(autosave.getSnapshot(), { kind: "sem-conexao" });
  assert.equal(autosave.leaving(), true);
  online = true;
  await autosave.online();
  assert.equal(sent.length, 2);
  assert.deepEqual(autosave.getSnapshot(), { kind: "guardado", at: "2026-12-06T12:02:00.000Z" });
  assert.equal(autosave.leaving(), false);
});

test("a conexão volta sem nada por guardar: não chama o servidor", async () => {
  const { autosave, sent } = setup();
  await autosave.online();
  assert.equal(sent.length, 0);
});

test("o servidor recusa (sessão terminada): mostra o motivo e continua por guardar", async () => {
  const { autosave, flush, type } = setup({ reply: () => ({ ok: false, message: "Sua sessão terminou." }) });
  type("AB");
  await flush();
  assert.deepEqual(autosave.getSnapshot(), { kind: "erro", message: "Sua sessão terminou." });
  assert.equal(autosave.leaving(), true);
});

test("o que muda enquanto guarda fica para a próxima vez", async () => {
  let release;
  const { autosave, sent, form, flush } = setup({
    reply: (_fields, count) => (count === 1 ? new Promise((resolve) => { release = () => resolve({ ok: true, value: { savedAt: "2026-12-06T12:01:00.000Z" } }); }) : { ok: true, value: { savedAt: "2026-12-06T12:02:00.000Z" } }),
  });
  form.fields = { queixa: ["AB"] };
  autosave.changed();
  const first = flush();
  await Promise.resolve();
  assert.deepEqual(autosave.getSnapshot(), { kind: "guardando" });
  form.fields = { queixa: ["ABC"] };
  autosave.changed();
  release();
  await first;
  assert.deepEqual(autosave.getSnapshot(), { kind: "guardando" });
  await flush();
  assert.deepEqual(sent.at(-1), { queixa: ["ABC"] });
  assert.deepEqual(autosave.getSnapshot(), { kind: "guardado", at: "2026-12-06T12:02:00.000Z" });
});

test("salvo de verdade sem sair da página (o formulário recomeça): a linha do rascunho some", async () => {
  const { autosave, sent, flush, type, form } = setup();
  type("AB");
  await flush();
  assert.equal(autosave.getSnapshot().kind, "guardado");
  autosave.submitted();
  form.fields = { queixa: ["AB salvo"] };
  autosave.reset();
  assert.deepEqual(autosave.getSnapshot(), { kind: "quieto" });
  assert.equal(autosave.leaving(), false);
  autosave.changed();
  await flush();
  assert.equal(sent.length, 1);
});
