import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { db, isPlatformArea } from "./prisma";
import { ACCOUNT_EVENT, assertNewPassword, endAllSessions, normalizeEmail, recordAccountEvent, type NewPassword } from "./account-security";
import { EMAIL_RE } from "./accounts-core";
import { emailConfigured, sendEmail } from "./email";
import { configuredAppUrl, platformDomain } from "./env-config";
import { firstName } from "./format";
import { inviteTokenHash, newInviteToken } from "./invite";
import { publicAddress } from "./network";
import { RESET_MINUTES, passwordChangedEmail, resetAllowed, resetEmail, resetLinkSafe, resetProblem, type ResetProblem } from "./password-reset-core";
import { hashPassword } from "./passwords";
import { isPlatformRole } from "./roles";
import { requestHost } from "./tenancy-core";
import { UserError } from "./user-error";

const RESET_MS = RESET_MINUTES * 60 * 1000;

/** Há como mandar a senha nova por e-mail: servidor de e-mail, endereço de confiança e fora do painel da plataforma. */
export async function passwordResetAvailable(): Promise<boolean> {
  if (!emailConfigured() || (await isPlatformArea())) return false;
  const list = await headers();
  return resetLinkSafe({ appUrl: configuredAppUrl(), domain: platformDomain(), host: requestHost((name) => list.get(name)) });
}

/**
 * A resposta é a mesma, exista a conta ou não, e sai antes do envio: nem o texto nem o tempo dizem
 * quem tem conta.
 */
export async function requestPasswordReset(emailInput: string): Promise<void> {
  if (!(await passwordResetAvailable())) throw new UserError("A senha por e-mail não está ligada aqui. Peça ajuda a quem criou a sua conta.");
  const email = normalizeEmail(emailInput);
  if (!EMAIL_RE.test(email)) throw new UserError("Confira o e-mail: parece faltar uma parte.");
  const [prisma, address] = await Promise.all([db(), publicAddress()]);
  after(async () => {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, role: true, deactivatedAt: true } });
    if (!user || user.deactivatedAt || isPlatformRole(user.role)) return;
    const now = new Date();
    const previous = await prisma.passwordReset.findMany({ where: { userId: user.id }, select: { createdAt: true } });
    if (!resetAllowed(previous.map((reset) => reset.createdAt), now)) return;
    const token = newInviteToken();
    await prisma.passwordReset.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date(now.getTime() - RESET_MS) } } });
    await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: inviteTokenHash(token), expiresAt: new Date(now.getTime() + RESET_MS) } });
    const { subject, text } = resetEmail({ firstName: firstName(user.name), url: `${address}/login/senha/${token}` });
    await sendEmail(user.email, subject, text);
  });
}

async function findReset(token: string) {
  const prisma = await db();
  return prisma.passwordReset.findUnique({ where: { tokenHash: inviteTokenHash(token) }, include: { user: true } });
}

export async function readPasswordReset(token: string): Promise<{ problem: ResetProblem } | { problem: null; name: string; email: string }> {
  const reset = await findReset(token);
  const problem = resetProblem(reset);
  return problem || !reset ? { problem: problem ?? "invalido" } : { problem: null, name: reset.user.name, email: reset.user.email };
}

export async function redeemPasswordReset(token: string, input: NewPassword): Promise<void> {
  const prisma = await db();
  const reset = await findReset(token);
  if (!reset || resetProblem(reset)) throw new UserError("Este endereço não vale mais. Peça outro na entrada, em Esqueci a senha.");
  assertNewPassword(reset.user, input, "Escolha uma senha diferente da atual.");
  const passwordHash = hashPassword(input.password);
  await prisma.$transaction(async (tx) => {
    // Uso único: dois envios ao mesmo tempo não trocam a senha duas vezes.
    const { count } = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) throw new UserError("Este endereço já foi usado.");
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() } });
    // Os outros endereços pedidos na mesma hora deixam de valer.
    await tx.passwordReset.deleteMany({ where: { userId: reset.userId, usedAt: null } });
  });
  await endAllSessions(reset.userId);
  await recordAccountEvent(reset.userId, reset.user, ACCOUNT_EVENT.passwordRecovered, "As sessões abertas foram encerradas");
  const { subject, text } = passwordChangedEmail({ firstName: firstName(reset.user.name) });
  after(() => sendEmail(reset.user.email, subject, text));
}
