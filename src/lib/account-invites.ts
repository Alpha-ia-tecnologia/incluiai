import "server-only";
import QRCode from "qrcode";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { manageableAccounts, type AccountRow } from "./accounts";
import { ACCOUNT_EVENT, assertNewPassword, endAllSessions, recordAccountEvent, type NewPassword } from "./account-security";
import { hashPassword } from "./passwords";
import { INVITE_DAYS, inviteProblem, inviteTokenHash, newInviteToken, type InviteProblem } from "./invite";
import { DAY_MS, formatDate } from "./dates";
import { publicAddress } from "./network";
import { UserError } from "./user-error";

const PER_BATCH = 100;

export type InvitableAccount = Pick<AccountRow, "id" | "name" | "email" | "role" | "schoolName" | "links" | "lastLoginAt"> & { invitedAt: Date | null; expiresAt: Date | null };

/** As contas que ainda não têm senha própria: as que recebem a carta de acesso. */
export async function invitableAccounts(manager: SessionUser): Promise<InvitableAccount[]> {
  const prisma = await db();
  const accounts = (await manageableAccounts(manager)).filter((account) => !account.deactivatedAt && account.mustChangePassword);
  const invites = await prisma.accountInvite.findMany({ where: { userId: { in: accounts.map((account) => account.id) } }, select: { userId: true, createdAt: true, expiresAt: true } });
  const byUser = new Map(invites.map((invite) => [invite.userId, invite]));
  return accounts.map(({ id, name, email, role, schoolName, links, lastLoginAt }) => ({
    id, name, email, role, schoolName, links, lastLoginAt, invitedAt: byUser.get(id)?.createdAt ?? null, expiresAt: byUser.get(id)?.expiresAt ?? null,
  }));
}

export type AccessLetter = { id: string; name: string; email: string; place: string; url: string; qrSvg: string; validUntil: string };

const placeOf = (account: InvitableAccount) => account.links.length ? account.links.map((link) => link.name).join(", ") : account.schoolName ?? "";

/** Gera os endereços, que aparecem só desta vez. A carta nova cancela a anterior da mesma conta. */
export async function createAccessLetters(manager: SessionUser, ids: string[]): Promise<AccessLetter[]> {
  const prisma = await db();
  const accounts = (await invitableAccounts(manager)).filter((account) => ids.includes(account.id));
  if (!accounts.length) throw new UserError("Marque pelo menos uma conta.");
  if (accounts.length > PER_BATCH) throw new UserError(`Gere no máximo ${PER_BATCH} cartas por vez.`);
  const address = await publicAddress();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * DAY_MS);
  const drafts = accounts.map((account) => ({ account, token: newInviteToken() }));
  await prisma.$transaction([
    prisma.accountInvite.deleteMany({ where: { userId: { in: accounts.map((account) => account.id) } } }),
    prisma.accountInvite.createMany({ data: drafts.map(({ account, token }) => ({ userId: account.id, tokenHash: inviteTokenHash(token), expiresAt, createdById: manager.id })) }),
  ]);
  const letters: AccessLetter[] = [];
  for (const { account, token } of drafts) {
    await recordAccountEvent(account.id, manager, ACCOUNT_EVENT.invited, `Vale até ${formatDate(expiresAt)}`);
    const url = `${address}/convite/${token}`;
    const qrSvg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
    letters.push({ id: account.id, name: account.name, email: account.email, place: placeOf(account), url, qrSvg, validUntil: formatDate(expiresAt) });
  }
  return letters;
}

async function findInvite(token: string) {
  const prisma = await db();
  return prisma.accountInvite.findUnique({ where: { tokenHash: inviteTokenHash(token) }, include: { user: true } });
}

export async function readInvite(token: string): Promise<{ problem: InviteProblem } | { problem: null; name: string; email: string }> {
  const invite = await findInvite(token);
  const problem = inviteProblem(invite);
  return problem || !invite ? { problem: problem ?? "invalido" } : { problem: null, name: invite.user.name, email: invite.user.email };
}

export async function redeemInvite(token: string, input: NewPassword): Promise<void> {
  const prisma = await db();
  const invite = await findInvite(token);
  if (!invite || inviteProblem(invite)) throw new UserError("Esta carta não vale mais. Peça outra a quem criou a sua conta.");
  assertNewPassword(invite.user, input, "Escolha uma senha diferente da temporária.");
  const passwordHash = hashPassword(input.password);
  await prisma.$transaction(async (tx) => {
    // Uso único: dois envios ao mesmo tempo não trocam a senha duas vezes.
    const { count } = await tx.accountInvite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) throw new UserError("Esta carta já foi usada.");
    await tx.user.update({ where: { id: invite.userId }, data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() } });
  });
  await endAllSessions(invite.userId);
  await recordAccountEvent(invite.userId, invite.user, ACCOUNT_EVENT.ownPasswordCreated, "Pela carta de acesso");
}
