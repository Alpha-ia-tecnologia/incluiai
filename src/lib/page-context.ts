import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { db } from "./prisma";
import { activeGrant, getCurrentUser, type SessionUser } from "./auth";
import { recordView } from "./audit";
import { canAccessStudent, isFamilyOf, studentPathFor } from "./policy";
import { can } from "./roles";
import { isTabVisible } from "./student-tab-list";
import { UserError } from "./user-error";
import { loadPlanning } from "./dua/plannings";
import { redirectToLogin } from "./login-redirect";

async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  return user;
}

// Quem pode ver o estudante, sem lançar nada. As páginas transformam a recusa em 404 ou
// redirecionamento (studentInView); o título da aba só lê o nome (studentTitle): um
// notFound dentro de generateMetadata deixava a página 404 sem título.
const studentAccess = cache(async (studentId: string) => {
  const user = await getCurrentUser();
  if (!user) return { denied: "login" } as const;
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, include: { school: true } });
  if (!student) return { denied: "missing" } as const;
  if (!canAccessStudent(user, student)) return { denied: "forbidden" } as const;
  const grant = can(user.role, "seeNames") ? null : await activeGrant(user, studentId);
  if (!can(user.role, "seeNames") && !grant) return { denied: "nominal" } as const;
  return { user, student, grant };
});

async function studentInView(studentId: string) {
  const access = await studentAccess(studentId);
  if ("denied" in access) {
    if (access.denied === "login") return redirectToLogin();
    if (access.denied === "missing") notFound();
    if (access.denied === "forbidden") redirect("/");
    redirect(`/acesso-nominal/${studentId}`);
  }
  return access;
}

/** Para o título da aba, sem 404 nem redirecionamento: o nome, só para quem abre a ficha;
 *  "missing" quando ela não existe (a página vira 404); null quando a página redireciona. */
export async function studentForTitle(studentId: string): Promise<{ name: string } | { missing: true } | null> {
  const access = await studentAccess(studentId);
  if ("denied" in access) return access.denied === "missing" ? { missing: true } : null;
  return can(access.user.role, "pedagogical") ? { name: access.student.name } : null;
}

// O layout sozinho não basta: em navegação parcial ele não roda de novo.
export const studentContext = cache(async (studentId: string) => {
  const { user, student, grant } = await studentInView(studentId);
  if (!can(user.role, "pedagogical")) redirect(studentPathFor(user, studentId));
  return {
    user, student, grant,
    can: {
      edit: can(user.role, "editRecord"),
      dua: can(user.role, "planDua"),
      clinical: can(user.role, "seeClinical"),
      recordAee: can(user.role, "recordAee"),
      validateReports: can(user.role, "validateReports"),
    },
  };
});

export type StudentContext = Awaited<ReturnType<typeof studentContext>>;
type StudentGuard = { tab: string } | { need: keyof StudentContext["can"]; otherwise: string };

export async function requireStudentPage(studentId: string, section: string, guard?: StudentGuard): Promise<StudentContext> {
  const context = await studentContext(studentId);
  if (guard && "tab" in guard && !isTabVisible(guard.tab, context.can)) redirect(`/estudantes/${studentId}`);
  if (guard && "need" in guard && !context.can[guard.need]) redirect(guard.otherwise);
  await recordView(context.user, studentId, section);
  return context;
}

export async function orNotFound<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof UserError && (error.kind === "not_found" || error.kind === "forbidden")) notFound();
    throw error;
  }
}

// Como o estudante: o título da aba lê o planejamento sem lançar (planningTitle).
const planningAccess = cache(async (planningId: string) => {
  const user = await getCurrentUser();
  if (!user) return null;
  try {
    return { user, ...(await loadPlanning(user, planningId)) };
  } catch (error) {
    if (error instanceof UserError && (error.kind === "not_found" || error.kind === "forbidden")) return null;
    throw error;
  }
});

export const planningContext = cache(async (planningId: string) => {
  await requireUser();
  return (await planningAccess(planningId)) ?? notFound();
});

/** Para o título da aba: o nome do planejamento, ou "missing" quando a página vira 404. */
export async function planningForTitle(planningId: string): Promise<{ name: string } | { missing: true } | null> {
  if (!(await getCurrentUser())) return null;
  const found = await planningAccess(planningId);
  return found ? { name: found.planning.title } : { missing: true };
}

const familyPortalContext = cache(async (studentId: string) => {
  const { user, student } = await studentInView(studentId);
  if (!can(user.role, "familyPortal") && !can(user.role, "pedagogical")) redirect(studentPathFor(user, studentId));
  return { user, student };
});

export async function requireFamilyPortal(studentId: string, section: string) {
  const context = await familyPortalContext(studentId);
  if (!isFamilyOf(context.user, studentId)) await recordView(context.user, studentId, section);
  return context;
}
