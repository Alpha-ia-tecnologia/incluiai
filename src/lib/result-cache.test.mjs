import test from "node:test";
import assert from "node:assert/strict";
import { createResultCache, createWriteMarks } from "./result-cache.ts";

function fixture(options = {}) {
  let time = 1_000;
  let loads = 0;
  const cache = createResultCache({ ttlMs: 100, max: 2, clock: () => time, ...options });
  const load = async () => `carga ${(loads += 1)}`;
  return { cache, load, advance: (ms) => { time += ms; }, now: () => time, loads: () => loads };
}

test("guardado: dentro do prazo, a mesma resposta; depois, refaz", async () => {
  const { cache, load, advance } = fixture();
  assert.equal(await cache.get("a", load), "carga 1");
  advance(99);
  assert.equal(await cache.get("a", load), "carga 1");
  advance(1);
  assert.equal(await cache.get("a", load), "carga 2");
});

test("guardado: cada chave tem a sua resposta", async () => {
  const { cache, load } = fixture();
  assert.equal(await cache.get("a", load), "carga 1");
  assert.equal(await cache.get("b", load), "carga 2");
  assert.equal(await cache.get("a", load), "carga 1");
});

test("guardado: duas pessoas ao mesmo tempo, uma conta só", async () => {
  const { cache, load, loads } = fixture();
  assert.deepEqual(await Promise.all([cache.get("a", load), cache.get("a", load)]), ["carga 1", "carga 1"]);
  assert.equal(loads(), 1);
});

test("guardado: quem acabou de gravar vê o número novo, e ele passa a valer para todos", async () => {
  const { cache, load, advance, now } = fixture();
  await cache.get("a", load);
  advance(10);
  const wroteAt = now();
  advance(10);
  assert.equal(await cache.get("a", load), "carga 1");
  assert.equal(await cache.get("a", load, { notBefore: wroteAt }), "carga 2");
  assert.equal(await cache.get("a", load), "carga 2");
  assert.equal(await cache.get("a", load, { notBefore: wroteAt }), "carga 2");
});

test("guardado: o que é rápido de calcular não fica guardado", async () => {
  const { cache, load } = fixture();
  assert.equal(await cache.get("a", load, { keep: () => false }), "carga 1");
  assert.equal(await cache.get("a", load), "carga 2");
});

test("guardado: uma falha não fica guardada", async () => {
  const { cache, load } = fixture();
  await assert.rejects(cache.get("a", async () => { throw new Error("banco fora"); }), /banco fora/);
  assert.equal(await cache.get("a", load), "carga 1");
});

test("guardado: no limite, sai o mais antigo", async () => {
  const { cache, load, loads } = fixture();
  await cache.get("a", load);
  await cache.get("b", load);
  await cache.get("c", load);
  await cache.get("b", load);
  assert.equal(loads(), 3);
  await cache.get("a", load);
  assert.equal(loads(), 4);
});

test("guardado: com prazo zero, sempre refaz", async () => {
  const { cache, load } = fixture({ ttlMs: 0 });
  assert.equal(await cache.get("a", load), "carga 1");
  assert.equal(await cache.get("a", load), "carga 2");
});

test("marcas de gravação: a última de cada pessoa, esquecida depois do prazo", () => {
  let time = 1_000;
  const marks = createWriteMarks({ keepMs: 100, clock: () => time });
  assert.equal(marks.last("ana"), 0);
  marks.note("ana");
  time += 50;
  marks.note("bia");
  assert.equal(marks.last("ana"), 1_000);
  assert.equal(marks.last("bia"), 1_050);
  time += 60;
  marks.note("caio");
  assert.equal(marks.last("ana"), 0);
  assert.equal(marks.last("bia"), 1_050);
});

test("guardado: o que venceu sai da memória quando entra outro", async () => {
  const { cache, load, advance } = fixture({ max: 10 });
  await cache.get("a", load);
  advance(60);
  await cache.get("b", load);
  assert.equal(cache.size(), 2);
  advance(60);
  await cache.get("c", load);
  assert.equal(cache.size(), 2);
});
