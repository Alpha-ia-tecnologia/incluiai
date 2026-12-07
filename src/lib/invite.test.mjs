import test from "node:test";
import assert from "node:assert/strict";
import { INVITE_DAYS, inviteProblem, inviteTokenHash, newInviteToken } from "./invite.ts";

const now = new Date("2026-12-07T12:00:00-03:00");
const later = new Date(now.getTime() + 86_400_000);
const invite = { expiresAt: later, usedAt: null, user: { mustChangePassword: true, deactivatedAt: null } };

test("convite: o endereço é secreto e só o resumo fica gravado", () => {
  const [a, b] = [newInviteToken(), newInviteToken()];
  assert.match(a, /^[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(a, b);
  assert.match(inviteTokenHash(a), /^[0-9a-f]{64}$/);
  assert.ok(!inviteTokenHash(a).includes(a));
  assert.equal(inviteTokenHash(a), inviteTokenHash(a));
});

test("convite: vale uma vez, por catorze dias, enquanto a pessoa não tem senha própria", () => {
  assert.equal(INVITE_DAYS, 14);
  assert.equal(inviteProblem(invite, now), null);
  assert.equal(inviteProblem(null, now), "invalido");
  assert.equal(inviteProblem({ ...invite, usedAt: now }, now), "usado");
  assert.equal(inviteProblem({ ...invite, user: { ...invite.user, mustChangePassword: false } }, now), "usado");
  assert.equal(inviteProblem({ ...invite, expiresAt: now }, now), "vencido");
  assert.equal(inviteProblem({ ...invite, user: { ...invite.user, deactivatedAt: now } }, now), "invalido");
});
