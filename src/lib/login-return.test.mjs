import { test } from "node:test";
import assert from "node:assert/strict";
import { afterLoginPath, loginHref, safeReturnPath } from "./login-return.ts";

test("só volta para um endereço da própria plataforma", () => {
  assert.equal(safeReturnPath("/estudantes/abc/estudo-de-caso"), "/estudantes/abc/estudo-de-caso");
  assert.equal(safeReturnPath("/estudantes/registrar-turma?turma=e1%7CTurma+B"), "/estudantes/registrar-turma?turma=e1%7CTurma+B");
  for (const value of ["https://outro.site/x", "//outro.site/x", "/\\outro.site", "estudantes", "", null, undefined, 42, "/login", "/login/duas-etapas", "/api/sessao", "/_next/static/x.js", "/a\nb", `/${"x".repeat(1200)}`]) {
    assert.equal(safeReturnPath(value), null, String(value).slice(0, 40));
  }
  assert.equal(safeReturnPath("/"), null);
});

test("o endereço do login leva junto o lugar de onde a pessoa saiu", () => {
  assert.equal(loginHref("/estudantes/abc/ppi?aviso=objetivo"), "/login?voltar=%2Festudantes%2Fabc%2Fppi%3Faviso%3Dobjetivo");
  assert.equal(loginHref("/"), "/login");
  assert.equal(loginHref(null), "/login");
  assert.equal(loginHref("//fora.site"), "/login");
});

test("depois de entrar: o lugar de antes, se for da mesma área; senão, o início", () => {
  assert.equal(afterLoginPath("/estudantes/abc", { platform: false }), "/estudantes/abc");
  assert.equal(afterLoginPath(null, { platform: false }), "/");
  assert.equal(afterLoginPath("/plataforma/municipios", { platform: false }), "/");
  assert.equal(afterLoginPath("/plataforma/municipios", { platform: true }), "/plataforma/municipios");
  assert.equal(afterLoginPath("/estudantes/abc", { platform: true }), "/plataforma");
  assert.equal(afterLoginPath("//fora.site", { platform: false }), "/");
});
