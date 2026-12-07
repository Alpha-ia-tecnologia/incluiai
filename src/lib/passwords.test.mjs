import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_PASSWORD, hashPassword, verifyPassword, verifyPasswordOrDummy } from "./passwords.ts";

test("a senha guardada confere com a mesma senha e só com ela, sem guardar o texto", () => {
  const stored = hashPassword("girassol no pátio azul");
  assert.equal(verifyPassword("girassol no pátio azul", stored), true);
  assert.equal(verifyPassword("girassol no patio azul", stored), false);
  assert.notEqual(hashPassword("girassol no pátio azul"), stored);
  assert.ok(!stored.includes("girassol"));
});

test("registro fora do formato não confere; conta inexistente nunca entra", () => {
  for (const bad of ["", "sem-separador", "sal:", ":resumo", "sal:zz"]) assert.equal(verifyPassword("girassol", bad), false, bad);
  assert.equal(verifyPasswordOrDummy("girassol", null), false);
  assert.equal(verifyPasswordOrDummy("girassol", hashPassword("girassol")), true);
});

test("conta que ainda não tem senha (convite) nunca entra, e a recusa demora o mesmo que a de uma senha errada", () => {
  assert.equal(verifyPassword("", NO_PASSWORD), false);
  assert.equal(verifyPassword(NO_PASSWORD, NO_PASSWORD), false);
  const time = (stored) => { const start = performance.now(); verifyPasswordOrDummy("girassol", stored); return performance.now() - start; };
  time(null);
  const [wrong, none] = [time(hashPassword("outra")), time(NO_PASSWORD)];
  assert.ok(none > wrong / 4, `sem senha: ${none} ms; senha errada: ${wrong} ms`);
});
