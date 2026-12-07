import test from "node:test";
import assert from "node:assert/strict";
import { LIST_STEP, listPage, readShown } from "./list-page.ts";

test("lista: até 100, tudo de uma vez", () => {
  assert.equal(LIST_STEP, 100);
  assert.deepEqual(listPage(100, 100), { shown: 100, more: null });
  assert.deepEqual(listPage(3, 100), { shown: 3, more: null });
});

test("lista: acima de 100, o resto vem aos poucos", () => {
  assert.deepEqual(listPage(240, 100), { shown: 100, more: { next: 200, count: 100 } });
  assert.deepEqual(listPage(240, 200), { shown: 200, more: { next: 300, count: 40 } });
  assert.deepEqual(listPage(240, 300), { shown: 240, more: null });
});

test("lista: o endereço só aceita os passos da lista", () => {
  assert.equal(readShown(""), 100);
  assert.equal(readShown("200"), 200);
  assert.equal(readShown("250"), 300);
  assert.equal(readShown("-5"), 100);
  assert.equal(readShown("tudo"), 100);
  assert.equal(readShown("999999"), 5000);
});
