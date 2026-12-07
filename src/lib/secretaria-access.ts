import "server-only";
import { db, withMunicipality } from "./prisma";
import { hashPassword } from "./passwords";
import { EMAIL_RE, temporaryPassword } from "./accounts-core";
import { ACCOUNT_EVENT, endAllSessions, normalizeEmail, resetTwoFactor } from "./account-security";
import { recordMunicipalityEvent, type Actor } from "./provisioning";
import { PLATFORM_ROLE } from "./tenancy-core";
import { UserError } from "./user-error";

export type SecretariaAccess = { email: string; password: string; created: boolean };

const PLATFORM = { actorName: "Administração da plataforma", actorRole: PLATFORM_ROLE };

/**
 * Novo acesso da Secretaria, pelo painel da plataforma: cria a conta ou, se o e-mail já é de
 * uma conta da Secretaria, devolve o acesso a ela (senha temporária, sessões encerradas, duas
 * etapas para ligar de novo). Fica no histórico do município e no da conta.
 */
export async function grantSecretariaAccess(municipality: { id: string; slug: string; status: string }, input: { name: string; email: string }, actor: Actor): Promise<SecretariaAccess> {
  if (municipality.status !== "ativo") throw new UserError("O ambiente precisa estar ativo para criar o acesso.");
  const email = normalizeEmail(input.email);
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!EMAIL_RE.test(email) || email.length > 160) throw new UserError("Confira o e-mail.");
  const password = temporaryPassword();
  const created = await withMunicipality(municipality.slug, async () => {
    const prisma = await db();
    const found = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (found && found.role !== "secretaria") throw new UserError("Este e-mail já é de uma conta com outro perfil neste município. Use outro e-mail.");
    if (found) {
      await prisma.user.update({ where: { id: found.id }, data: { passwordHash: hashPassword(password), mustChangePassword: true, deactivatedAt: null, invites: { deleteMany: {} } } });
      await resetTwoFactor(found.id);
      await endAllSessions(found.id);
      await prisma.accountEvent.create({ data: { userId: found.id, ...PLATFORM, action: ACCOUNT_EVENT.passwordReset, detail: "Senha temporária entregue pela administração da plataforma; as sessões foram encerradas" } });
      return false;
    }
    if (name.length < 3 || name.length > 120) throw new UserError("Escreva o nome da pessoa (de 3 a 120 caracteres).");
    const user = await prisma.user.create({ data: { name, email, role: "secretaria", passwordHash: hashPassword(password), mustChangePassword: true } });
    await prisma.accountEvent.create({ data: { userId: user.id, ...PLATFORM, action: ACCOUNT_EVENT.created, detail: "Conta da Secretaria. Senha temporária entregue pela administração da plataforma" } });
    return true;
  });
  await recordMunicipalityEvent(municipality.id, actor, created ? "criou um acesso da Secretaria" : "redefiniu um acesso da Secretaria", email);
  return { email, password, created };
}
