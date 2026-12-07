import "server-only";
import { recordView } from "./audit";
import type { SessionUser } from "./auth";
import { classKeyOf } from "./class-lessons";
import { dayEnd, dayStart } from "./dates";
import { CLOSE_STATES, closeState, reportFor, type ClosePeriod } from "./period-close";
import { studentScopeWhere } from "./policy";
import { db } from "./prisma";
import { createReport } from "./reports";
import { can } from "./roles";
import { UserError } from "./user-error";

/** Rascunhos por vez: cada um junta os registros de um estudante no período. */
export const DRAFTS_AT_ONCE = 40;
/** Relatórios por impressão. */
export const PRINTS_AT_ONCE = 60;

/** Os estudantes em acompanhamento, cada um com o relatório do período: o que falta fazer primeiro. */
export async function closingBoard(user: SessionUser, period: ClosePeriod) {
  if (!can(user.role, "editRecord")) return [];
  const prisma = await db();
  const students = await prisma.student.findMany({
    where: { status: "ativo", ...studentScopeWhere(user) },
    select: {
      id: true, name: true, gradeYear: true, className: true, schoolId: true, school: { select: { name: true } },
      reports: {
        where: { periodEnd: { gte: dayStart(period.start), lte: dayEnd(period.end) } },
        select: { id: true, status: true, periodEnd: true, createdAt: true, updatedAt: true, validatedAt: true, validatedByName: true, familyOpenedAt: true },
      },
      userLinks: { where: { user: { role: "familia", deactivatedAt: null } }, select: { id: true }, take: 1 },
    },
    orderBy: { name: "asc" },
  });
  const order = new Map(CLOSE_STATES.map(({ key }, index) => [key, index]));
  return students
    .map(({ reports, userLinks, ...student }) => {
      const report = reportFor(reports, period);
      return { ...student, classKey: classKeyOf(student), report, state: closeState(report), family: userLinks.length > 0 };
    })
    .sort((a, b) => order.get(a.state)! - order.get(b.state)! || a.name.localeCompare(b.name, "pt-BR"));
}

/** Um rascunho para cada estudante sem relatório no período (e na turma, se escolhida). */
export async function createMissingReports(user: SessionUser, period: ClosePeriod, classKey: string): Promise<{ created: number; left: number }> {
  if (!can(user.role, "editRecord")) throw new UserError("Seu perfil não faz o relatório do período.", "forbidden");
  const missing = (await closingBoard(user, period)).filter((row) => row.state === "sem_relatorio" && (!classKey || row.classKey === classKey));
  if (!missing.length) throw new UserError("Todos os estudantes já têm relatório neste período.", "conflict");
  const now = missing.slice(0, DRAFTS_AT_ONCE);
  for (const student of now) await createReport(user, student.id, period.start, period.end);
  return { created: now.length, left: missing.length - now.length };
}

/** Os relatórios validados, para imprimir de uma vez. Cada um conta como leitura da ficha do estudante. */
export async function reportsToPrint(user: SessionUser, period: ClosePeriod, classKey: string) {
  const ready = (await closingBoard(user, period)).filter((row) => row.report?.status === "validado" && (!classKey || row.classKey === classKey));
  const now = ready.sort((a, b) => a.className.localeCompare(b.className, "pt-BR") || a.name.localeCompare(b.name, "pt-BR")).slice(0, PRINTS_AT_ONCE);
  const prisma = await db();
  const reports = await prisma.studentReport.findMany({ where: { id: { in: now.map((row) => row.report!.id) } } });
  await Promise.all(now.map((row) => recordView(user, row.id, "Impressão do relatório do período")));
  return { reports: now.map((row) => reports.find((report) => report.id === row.report!.id)!), left: ready.length - now.length };
}
