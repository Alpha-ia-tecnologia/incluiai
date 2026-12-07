// Sem "server-only": o resumo semanal por e-mail conta as pendências no agendador (src/lib/reminders.ts).
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { studentScopeWhere } from "./policy";
import { can } from "./roles";
import { studentAlerts } from "./insights";
import { REASSESS_WEEKS } from "./assessment";
import { incompleteWhere } from "./enrollment";
import { buildQueue, queueSince, type Queue } from "./work-queue-core";

const RECENT_ENTRIES = 40;
const RECENT_SESSIONS = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function loadWorkQueue(user: SessionUser, now: Date = new Date()): Promise<{ queue: Queue; students: number }> {
  const prisma = await db();
  const since = queueSince(now);
  const scoped = { status: "ativo", ...studentScopeWhere(user) };
  const inScope = { student: scoped };
  const [students, records, familyNotes, checkIns, guidance, suggestions, planDrafts, incompleteRegistries, privacyRequests, agreements] = await Promise.all([
    prisma.student.findMany({
      where: scoped,
      select: {
        id: true, name: true, createdAt: true, hasAEE: true,
        caseStudy: { select: { status: true, updatedAt: true } },
        profile: { select: { updatedAt: true } },
        assessments: { orderBy: { appliedAt: "desc" }, take: 1, select: { appliedAt: true } },
        aeeSessions: { orderBy: { date: "desc" }, take: RECENT_SESSIONS, select: { date: true, status: true } },
        plans: { where: { status: "ativo" }, orderBy: { createdAt: "desc" }, take: 1, include: { objectives: true } },
        diaryEntries: { orderBy: { date: "desc" }, take: RECENT_ENTRIES },
      },
      orderBy: { name: "asc" },
    }),
    prisma.diaryEntry.findMany({
      where: { ...inScope, date: { gte: since }, OR: [{ authorId: null }, { authorId: { not: user.id } }] },
      select: { studentId: true, date: true, authorName: true },
    }),
    prisma.familyNote.findMany({ where: { ...inScope, date: { gte: since } }, select: { studentId: true, date: true, author: true, note: true } }),
    prisma.familyCheckIn.findMany({ where: { ...inScope, createdAt: { gte: since } }, select: { studentId: true, createdAt: true, authorName: true } }),
    prisma.intersectorReport.findMany({ where: { ...inScope, createdAt: { gte: since } }, select: { studentId: true, createdAt: true, authorName: true } }),
    prisma.activity.findMany({ where: { ...inScope, status: "sugerida" }, select: { studentId: true, createdAt: true } }),
    prisma.planDraft.findMany({ where: inScope, select: { studentId: true, createdAt: true } }),
    can(user.role, "management") && can(user.role, "editRecord") ? prisma.student.count({ where: { AND: [scoped, incompleteWhere] } }) : 0,
    can(user.role, "management") ? prisma.privacyRequest.findMany({ where: { status: "aberto", student: studentScopeWhere(user) }, select: { dueAt: true } }) : [],
    // Quem ficou com o passo; a coordenação e a gestão veem todos, e quem registrou vê o que ficou com alguém de fora da escola.
    can(user.role, "editRecord") ? prisma.meeting.findMany({
      where: { ...inScope, nextStep: { not: null }, nextDue: { not: null }, doneAt: null, ...(can(user.role, "management") ? {} : { OR: [{ nextOwnerId: user.id }, { nextOwnerId: null, authorId: user.id }] }) },
      select: { id: true, studentId: true, nextStep: true, nextOwner: true, nextDue: true },
    }) : [],
  ]);
  const queue = buildQueue({
    students: students.map((student) => {
      const plan = student.plans[0] ?? null;
      return {
        id: student.id,
        name: student.name,
        createdAt: student.createdAt,
        alerts: studentAlerts({ plans: student.plans, entries: student.diaryEntries, hasAee: student.hasAEE, aeeSessions: student.aeeSessions, now }),
        reviewDate: plan?.reviewDate ?? null,
        caseStudy: student.caseStudy,
        hasPlan: Boolean(plan),
        hasRecord: student.diaryEntries.length > 0,
        reassessDue: student.assessments[0] ? new Date(student.assessments[0].appliedAt.getTime() + REASSESS_WEEKS * 7 * DAY_MS) : null,
        profileReviewedAt: student.profile?.updatedAt ?? null,
      };
    }),
    records: records.map((record) => ({ studentId: record.studentId, date: record.date, author: record.authorName })),
    familyNotes,
    checkIns: checkIns.map((item) => ({ studentId: item.studentId, date: item.createdAt, author: item.authorName })),
    guidance: guidance.map((item) => ({ studentId: item.studentId, date: item.createdAt, author: item.authorName })),
    suggestions: suggestions.map((item) => ({ studentId: item.studentId, date: item.createdAt })),
    planDrafts: planDrafts.map((item) => ({ studentId: item.studentId, date: item.createdAt })),
    incompleteRegistries,
    privacyRequests: privacyRequests.map((request) => request.dueAt),
    agreements: agreements.map((meeting) => ({ id: meeting.id, studentId: meeting.studentId, step: meeting.nextStep ?? "", owner: meeting.nextOwner ?? "", due: meeting.nextDue! })),
  }, { now, nominal: can(user.role, "seeNames") });
  return { queue, students: students.length };
}
