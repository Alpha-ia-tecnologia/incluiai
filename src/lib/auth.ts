import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { db, isPlatformArea } from "./prisma";
import { SESSION_COOKIE, hashSessionToken, newSessionToken, sessionExpiry, sessionState, shouldTouchSession } from "./session-core";
import { can, isLinkedRole, isPlatformRole, isRole, type Role } from "./roles";
import { canWorkWithStudent, linkedStudentIds } from "./policy";
import { UserError } from "./user-error";
import { requireTwoFactor, secureCookies } from "./env-config";
import { redirectToLogin } from "./login-redirect";

async function writeSessionCookie(token: string, expires: Date): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", expires });
}

export async function createSession(userId: string, { pending = false, remembered = false }: { pending?: boolean; remembered?: boolean } = {}): Promise<void> {
  const prisma = await db();
  const token = newSessionToken();
  const expiresAt = sessionExpiry({ pending, remembered });
  await prisma.session.create({ data: { tokenHash: hashSessionToken(token), userId, expiresAt, mfaPending: pending, remembered } });
  if (!pending) await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await writeSessionCookie(token, expiresAt);
}

export async function upgradeSession(pendingSessionId: string, userId: string): Promise<void> {
  const prisma = await db();
  const pending = await prisma.session.findFirst({ where: { id: pendingSessionId, mfaPending: true }, select: { remembered: true } });
  await prisma.session.deleteMany({ where: { id: pendingSessionId, mfaPending: true } });
  await createSession(userId, { remembered: pending?.remembered });
}

async function sessionFromCookie() {
  const prisma = await db();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { include: { studentLinks: { select: { studentId: true }, orderBy: { createdAt: "asc" } } } } },
  });
}

export async function currentSessionId(): Promise<string | null> {
  return (await sessionFromCookie())?.id ?? null;
}

export async function getPendingLogin() {
  const session = await sessionFromCookie();
  if (!session?.mfaPending || session.user.deactivatedAt || sessionState(session) !== "valida") return null;
  return { sessionId: session.id, startedAt: session.createdAt, user: session.user };
}

export function loginStep(user: { role: string; mustChangePassword: boolean; totpEnabledAt: Date | null }): "nova-senha" | "duas-etapas" | null {
  if (user.mustChangePassword) return "nova-senha";
  if (user.totpEnabledAt || twoFactorRequired(user.role)) return "duas-etapas";
  return null;
}

export function twoFactorRequired(role: string): boolean {
  return requireTwoFactor() && can(role, "twoFactor");
}

export async function destroySession(): Promise<void> {
  const prisma = await db();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  store.delete(SESSION_COOKIE);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  schoolId: string | null;
  studentIds: string[];
};

/** A sessão do cookie, se ainda vale para entrar (sem renovar); a vencida ou de conta desativada é apagada. */
async function usableSession(now: Date) {
  const prisma = await db();
  const session = await sessionFromCookie();
  if (!session) return null;
  if (sessionState(session, now) !== "valida" || session.user.deactivatedAt) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  const { user } = session;
  if (!isRole(user.role) || session.mfaPending || user.mustChangePassword || (twoFactorRequired(user.role) && !user.totpEnabledAt)) return null;
  return session;
}

const sessionUser = cache(async (): Promise<SessionUser | null> => {
  const prisma = await db();
  const now = new Date();
  const session = await usableSession(now);
  if (!session) return null;
  const { user } = session;
  const role = user.role;
  if (!isRole(role)) return null;
  if (shouldTouchSession(session.lastSeenAt, now)) await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  const linked = isLinkedRole(role);
  if (linked && !user.studentLinks.length && user.studentId) {
    await prisma.studentLink.upsert({
      where: { userId_studentId: { userId: user.id, studentId: user.studentId } },
      create: { userId: user.id, studentId: user.studentId },
      update: {},
    }).catch(() => null);
  }
  return { id: user.id, name: user.name, email: user.email, role, schoolId: user.schoolId, studentIds: linked ? linkedStudentIds(user) : [] };
});

/** Os horários da sessão (em ms), com o "agora" do servidor, para o navegador descontar a diferença do relógio dele. */
export type ServerSessionClock = { expiresAt: number; lastSeenAt: number; remembered: boolean; now: number };

/** Os horários da sessão em uso, sem renovar: o navegador pergunta antes de avisar que ela vai terminar. */
export async function sessionClock(): Promise<ServerSessionClock | null> {
  const now = new Date();
  const session = await usableSession(now);
  return session ? { expiresAt: session.expiresAt.getTime(), lastSeenAt: session.lastSeenAt.getTime(), remembered: session.remembered, now: now.getTime() } : null;
}

/** "Lembrar neste celular": 30 dias sem digitar a senha, só na conta da família, que usa o próprio aparelho. */
export const canRememberDevice = (role: string): boolean => can(role, "familyPortal");

/** Lembra ou esquece o aparelho em uso: a sessão aberta ganha (ou perde) os 30 dias. */
export async function setDeviceRemembered(remembered: boolean): Promise<void> {
  const now = new Date();
  const session = await usableSession(now);
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session || !token || !canRememberDevice(session.user.role)) throw new UserError("Só a conta da família pode ficar aberta neste aparelho.", "forbidden");
  const prisma = await db();
  const expiresAt = sessionExpiry({ pending: false, remembered }, now);
  await prisma.session.update({ where: { id: session.id }, data: { remembered, expiresAt, lastSeenAt: now } });
  await writeSessionCookie(token, expiresAt);
}

/** Renova a sessão agora (a pessoa está digitando ou pediu para continuar); o limite de 8 horas não muda. */
export async function keepSessionAlive(): Promise<ServerSessionClock | null> {
  const lastSeenAt = new Date();
  const session = await usableSession(lastSeenAt);
  if (!session) return null;
  const prisma = await db();
  await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt } });
  return { expiresAt: session.expiresAt.getTime(), lastSeenAt: lastSeenAt.getTime(), remembered: session.remembered, now: lastSeenAt.getTime() };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const user = await sessionUser();
  return user && !isPlatformRole(user.role) ? user : null;
}

/** Quem está na sessão, da rede ou da plataforma: só para cuidar da própria conta. */
export async function getAccountUser(): Promise<SessionUser | null> {
  return sessionUser();
}

export async function getPlatformUser(): Promise<SessionUser | null> {
  const user = await sessionUser();
  return user && isPlatformRole(user.role) ? user : null;
}

export async function requirePlatformUser(): Promise<SessionUser> {
  if (!(await isPlatformArea())) notFound();
  const user = await getPlatformUser();
  if (!user) return redirectToLogin();
  return user;
}

export const NOMINAL_ACCESS_HOURS = 8;
export async function activeGrant(user: SessionUser, studentId: string): Promise<{ expiresAt: Date } | null> {
  const prisma = await db();
  return prisma.accessGrant.findFirst({ where: { userId: user.id, studentId, expiresAt: { gt: new Date() } }, orderBy: { expiresAt: "desc" }, select: { expiresAt: true } });
}

export const studentForbidden = () => new UserError("Você não tem permissão para esta ação com este estudante.", "forbidden");

export async function assertStudentTeam(user: SessionUser, studentId: string) {
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true, name: true, schoolId: true, className: true } });
  if (!student || !canWorkWithStudent(user, student)) throw studentForbidden();
  return student;
}
