import "server-only";
import { notifyFamily } from "./notifications";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { can } from "./roles";
import { AUDIT_ACTION, recordChange } from "./audit";
import { invalidateStudent } from "./invalidate";
import { UserError } from "./user-error";
import { bnccSkill } from "./bncc";
import { parseCaseStudy } from "./case-study";
import { DIMENSIONS } from "./scale";
import { draftOpinion, opinionProblem, periodProblem, supportAt, topItems, type ReportData } from "./period-report";
import { dayEnd, dayStart, isoToBr } from "./dates";
import { compareAreas } from "./assessment";
import { answersOf } from "./assessments";
import { splitItems } from "./format";
import { STEPS_LIMIT } from "./support-steps";

export async function collectReportData(studentId: string, start: string, end: string): Promise<ReportData> {
  const prisma = await db();
  const from = dayStart(start);
  const to = dayEnd(end);
  const student = await prisma.student.findUniqueOrThrow({
    where: { id: studentId },
    include: {
      school: { select: { name: true } },
      caseStudy: { select: { status: true, content: true } },
      plans: { where: { createdAt: { lte: to }, OR: [{ closedAt: null }, { closedAt: { gte: from } }] }, include: { objectives: { where: { createdAt: { lte: to } }, orderBy: { createdAt: "asc" } } } },
      diaryEntries: { where: { date: { lte: to } }, select: { date: true, objectiveId: true, supportLevel: true, participation: true, whatWorked: true, activity: { select: { title: true } } } },
      aeeSessions: { where: { date: { gte: from, lte: to } }, select: { status: true } },
      materials: { where: { status: "aprovado", approvedAt: { gte: from, lte: to } }, select: { title: true }, orderBy: { approvedAt: "asc" } },
      familyNotes: { where: { date: { gte: from, lte: to } }, select: { id: true } },
      intersectorReports: { where: { createdAt: { gte: from, lte: to } }, select: { id: true } },
      consent: { select: { therapistLink: true } },
      assessments: { where: { appliedAt: { lte: to } }, orderBy: { appliedAt: "asc" }, select: { appliedAt: true, answers: true } },
    },
  });
  const inside = student.assessments.filter((item) => item.appliedAt >= from);
  const before = student.assessments.filter((item) => item.appliedAt < from).at(-1) ?? inside[0];
  const assessment = inside.length && before
    ? compareAreas(answersOf(before.answers), answersOf(inside.at(-1)!.answers)).filter((row) => row.start !== null || row.end !== null).map(({ label, start, end }) => ({ label, start, end }))
    : null;
  const inPeriod = student.diaryEntries.filter((entry) => entry.date >= from);
  const caseStudy = parseCaseStudy(student.caseStudy?.content);
  const objectives = student.plans.flatMap((plan) => plan.objectives).map((objective) => {
    const entries = student.diaryEntries.filter((entry) => entry.objectiveId === objective.id);
    const skill = bnccSkill(objective.bnccCode);
    return {
      description: objective.description,
      dimension: DIMENSIONS[objective.dimension] ?? objective.dimension,
      bncc: skill ? { code: skill.code, component: skill.component, description: skill.description } : null,
      status: objective.status,
      supportStart: supportAt(entries, from, objective.currentSupport) ?? objective.currentSupport,
      supportEnd: entries.some((entry) => entry.date >= from) ? supportAt(entries, to, null) : null,
      records: entries.filter((entry) => entry.date >= from).length,
      action: objective.action,
      target: objective.targetSupport,
      lessons: entries.filter((entry) => entry.date >= from).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(-STEPS_LIMIT.full).map((entry) => ({ date: entry.date.toISOString(), level: entry.supportLevel, participation: entry.participation })),
    };
  });
  return {
    version: 1,
    period: { start, end },
    student: { name: student.name, gradeYear: student.gradeYear, className: student.className, school: student.school.name },
    caseStudy: { concluded: student.caseStudy?.status === "concluido", synthesis: caseStudy.sintese?.trim() || null, needs: splitItems(caseStudy.necessidades) },
    objectives,
    aee: {
      done: student.aeeSessions.filter((session) => session.status === "realizado").length,
      absences: student.aeeSessions.filter((session) => session.status === "falta").length,
      cancelled: student.aeeSessions.filter((session) => session.status === "cancelamento").length,
    },
    strategies: topItems(inPeriod.flatMap((entry) => splitItems(entry.whatWorked))),
    activities: [...new Set(inPeriod.flatMap((entry) => (entry.activity ? [entry.activity.title] : [])))].slice(0, 12),
    materials: [...new Set(student.materials.map((material) => material.title))].slice(0, 12),
    familyNotes: student.familyNotes.length,
    therapistReports: student.consent?.therapistLink ? student.intersectorReports.length : 0,
    assessment,
  };
}

export const reportData = (stored: string): ReportData => JSON.parse(stored) as ReportData;
export const periodLabel = (data: Pick<ReportData, "period">) => `${isoToBr(data.period.start)} a ${isoToBr(data.period.end)}`;

export async function createReport(user: SessionUser, studentId: string, start: string, end: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const problem = periodProblem(start, end);
  if (problem) throw new UserError(problem);
  const data = await collectReportData(studentId, start, end);
  const report = await prisma.studentReport.create({
    data: {
      studentId, periodStart: dayStart(start), periodEnd: dayEnd(end), data: JSON.stringify(data), opinion: draftOpinion(data),
      createdById: user.id, createdByName: user.name, updatedByName: user.name,
    },
    select: { id: true },
  });
  invalidateStudent(studentId);
  return report;
}

async function draftFor(user: SessionUser, studentId: string, reportId: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const report = await prisma.studentReport.findFirst({ where: { id: reportId, studentId } });
  if (!report) throw new UserError("Relatório não encontrado.", "not_found");
  if (report.status === "validado") throw new UserError("Relatório validado não muda mais.", "conflict");
  return report;
}

export async function saveOpinion(user: SessionUser, studentId: string, reportId: string, opinion: string) {
  const prisma = await db();
  await draftFor(user, studentId, reportId);
  await prisma.studentReport.update({ where: { id: reportId }, data: { opinion: opinion.slice(0, 8000), updatedByName: user.name } });
  invalidateStudent(studentId);
}

export async function refreshReport(user: SessionUser, studentId: string, reportId: string) {
  const prisma = await db();
  const report = await draftFor(user, studentId, reportId);
  const current = reportData(report.data);
  const data = await collectReportData(studentId, current.period.start, current.period.end);
  await prisma.studentReport.update({ where: { id: reportId }, data: { data: JSON.stringify(data), updatedByName: user.name } });
  invalidateStudent(studentId);
}

export async function validateReport(user: SessionUser, studentId: string, reportId: string) {
  const prisma = await db();
  if (!can(user.role, "validateReports")) throw new UserError("Quem valida o relatório é o professor do AEE ou a coordenação.", "forbidden");
  const report = await draftFor(user, studentId, reportId);
  const problem = opinionProblem(report.opinion);
  if (problem) throw new UserError(problem);
  const data = reportData(report.data);
  await prisma.$transaction([
    prisma.studentReport.update({ where: { id: reportId }, data: { status: "validado", validatedById: user.id, validatedByName: user.name, validatedAt: new Date() } }),
    prisma.timelineEvent.create({ data: { studentId, type: "avaliacao", title: "Relatório do período validado", description: `${periodLabel(data)}, por ${user.name}. A família vê no portal.` } }),
  ]);
  await recordChange(user, studentId, AUDIT_ACTION.validated, `Relatório do período (${periodLabel(data)})`);
  await notifyFamily(studentId, "relatorio_validado", `/familia/${studentId}/relatorios/${reportId}`);
  invalidateStudent(studentId);
}

/** A família abriu o relatório validado: a escola vê no fechamento do período. Vale a primeira vez. */
export async function markOpenedByFamily(reportId: string): Promise<void> {
  const prisma = await db();
  await prisma.studentReport.updateMany({ where: { id: reportId, status: "validado", familyOpenedAt: null }, data: { familyOpenedAt: new Date() } });
}

export async function deleteDraft(user: SessionUser, studentId: string, reportId: string) {
  const prisma = await db();
  await draftFor(user, studentId, reportId);
  await prisma.studentReport.delete({ where: { id: reportId } });
  invalidateStudent(studentId);
}
