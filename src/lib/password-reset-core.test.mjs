import { test } from "node:test";
import assert from "node:assert/strict";
import { RESET_LIMIT, RESET_MINUTES, passwordChangedEmail, resetAllowed, resetEmail, resetLinkSafe, resetProblem } from "./password-reset-core.ts";

const now = new Date("2026-12-06T10:00:00-03:00");
const inMinutes = (n) => new Date(now.getTime() + n * 60 * 1000);
const open = { expiresAt: inMinutes(30), usedAt: null, user: { deactivatedAt: null } };

test("o endereço do e-mail vale 1 hora, uma vez só, e só para conta ativa", () => {
  assert.equal(RESET_MINUTES, 60);
  assert.equal(resetProblem(open, now), null);
  assert.equal(resetProblem(null, now), "invalido");
  assert.equal(resetProblem({ ...open, user: { deactivatedAt: now } }, now), "invalido");
  assert.equal(resetProblem({ ...open, usedAt: inMinutes(-5) }, now), "usado");
  assert.equal(resetProblem({ ...open, expiresAt: now }, now), "vencido");
});

test("no máximo 3 pedidos por hora para a mesma conta: ninguém enche a caixa de outra pessoa", () => {
  assert.equal(RESET_LIMIT, 3);
  assert.equal(resetAllowed([], now), true);
  assert.equal(resetAllowed([inMinutes(-50), inMinutes(-10)], now), true);
  assert.equal(resetAllowed([inMinutes(-50), inMinutes(-10), inMinutes(-1)], now), false);
  assert.equal(resetAllowed([inMinutes(-90), inMinutes(-10), inMinutes(-1)], now), true);
});

// O endereço vai num e-mail: se viesse do cabeçalho Host, quem faz o pedido escolheria para onde ele aponta.
test("o link só sai com um endereço de confiança: o configurado, o do município ou o da própria máquina", () => {
  assert.equal(resetLinkSafe({ appUrl: "https://aee.cidade.gov.br", domain: null, host: "qualquer.example" }), true);
  assert.equal(resetLinkSafe({ appUrl: null, domain: "incluiedu.com.br", host: "cidade.incluiedu.com.br" }), true);
  assert.equal(resetLinkSafe({ appUrl: null, domain: "incluiedu.com.br", host: "outro.example" }), false);
  assert.equal(resetLinkSafe({ appUrl: null, domain: null, host: "localhost:3000" }), true);
  assert.equal(resetLinkSafe({ appUrl: null, domain: null, host: "127.0.0.1:3214" }), true);
  assert.equal(resetLinkSafe({ appUrl: null, domain: null, host: "localhost.example" }), false);
  assert.equal(resetLinkSafe({ appUrl: null, domain: null, host: "outro.example" }), false);
  assert.equal(resetLinkSafe({ appUrl: null, domain: null, host: null }), false);
});

test("o e-mail traz o endereço, o prazo e o que fazer se não foi a pessoa", () => {
  const { subject, text } = resetEmail({ firstName: "Marta", url: "https://aee.cidade.gov.br/login/senha/abc" });
  assert.equal(subject, "IncluiEdu: criar uma senha nova");
  assert.match(text, /^Olá, Marta\./);
  assert.match(text, /\nhttps:\/\/aee\.cidade\.gov\.br\/login\/senha\/abc\n/);
  assert.match(text, /vale por 1 hora e serve uma vez só/);
  assert.match(text, /Se não foi você, ignore esta mensagem: a senha continua a mesma\./);
});

test("depois da troca, um aviso sem endereço nenhum", () => {
  const { subject, text } = passwordChangedEmail({ firstName: "Marta" });
  assert.equal(subject, "IncluiEdu: a sua senha foi trocada");
  assert.match(text, /Se não foi você, avise a escola ou a Secretaria de Educação\./);
  assert.doesNotMatch(text, /https?:/);
});
