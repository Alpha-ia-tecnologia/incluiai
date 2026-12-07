import "server-only";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { AUDIT_ACTION, recordChange } from "./audit";
import { DAY_MS } from "./dates";
import { invalidateStudent } from "./invalidate";
import { notifyFamily, notifyPrivacyRequest } from "./notifications";
import { NETWORK_SETTINGS_ID, networkSettings } from "./paper-consents";
import { canManageEnrollment, isFamilyOf, studentScopeWhere } from "./policy";
import { can } from "./roles";
import { DEFAULT_REQUEST_DAYS, REQUEST_LABEL, confirmsName, copyUntil, guardStatus, readAnswer, readPrivacySettings, readRequest, requestDue, requestLabel, type PrivacySettings, type PrivacySettingsInput, type RequestInput } from "./privacy-core";
import { copySections } from "./data-copy-core";
import { UserError } from "./user-error";

// Central de privacidade (LGPD): o aviso e o encarregado, os pedidos das famílias, os acessos justificados e a guarda de quem saiu.

export async function privacySettings(): Promise<PrivacySettings & { by: string | null; at: Date | null }> {
  const row = await networkSettings();
  return {
    dpoName: row?.dpoName ?? null, dpoEmail: row?.dpoEmail ?? null, dpoPhone: row?.dpoPhone ?? null, privacyNotice: row?.privacyNotice ?? null,
    requestDays: row?.requestDays ?? DEFAULT_REQUEST_DAYS, guardYears: row?.guardYears ?? null, by: row?.privacyBy ?? null, at: row?.privacyAt ?? null,
  };
}

export const canSetPrivacy = (user: Pick<SessionUser, "role">) => can(user.role, "configureAi");
export const canSeePrivacyCenter = (user: Pick<SessionUser, "role">) => can(user.role, "management");

export async function savePrivacySettings(user: SessionUser, input: PrivacySettingsInput): Promise<void> {
  if (!canSetPrivacy(user)) throw new UserError("Só a Secretaria muda o aviso de privacidade.", "forbidden");
  const settings = readPrivacySettings(input);
  if (settings.problems) throw new UserError("Confira os campos marcados.", "invalid", settings.problems);
  const prisma = await db();
  const data = { ...settings, privacyBy: user.name, privacyAt: new Date() };
  await prisma.networkSettings.upsert({ where: { id: NETWORK_SETTINGS_ID }, create: { id: NETWORK_SETTINGS_ID, ...data }, update: data });
}

const studentFields = { id: true, name: true, status: true, schoolId: true, school: { select: { name: true } } } as const;

/** A família pede pelo portal; a coordenação e a gestão registram o pedido feito na escola, em nome de quem pediu. */
export async function createPrivacyRequest(user: SessionUser, studentId: string, input: RequestInput & { askedBy: string }): Promise<void> {
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: studentFields });
  const family = isFamilyOf(user, studentId);
  if (!student || (!family && !canManageEnrollment(user, student))) throw new UserError("Só a família do estudante faz este pedido.", "forbidden");
  const askedBy = input.askedBy.trim().replace(/\s+/g, " ").slice(0, 120);
  if (!family && askedBy.length < 3) throw new UserError("Informe quem da família fez o pedido.");
  const request = readRequest(input);
  if (request.error !== undefined) throw new UserError(request.error);
  const open = await prisma.privacyRequest.findFirst({ where: { studentId, kind: request.kind, status: "aberto" }, select: { id: true } });
  if (open) throw new UserError(`Já há um pedido em andamento: ${REQUEST_LABEL[request.kind].toLowerCase()}. Aguarde a resposta.`, "conflict");
  const { requestDays } = await privacySettings();
  const now = new Date();
  await prisma.privacyRequest.create({
    data: { studentId, kind: request.kind, text: request.text, dueAt: requestDue(now, requestDays), authorId: user.id, authorName: family ? user.name : askedBy, createdAt: now },
  });
  await recordChange(user, studentId, AUDIT_ACTION.recorded, `Pedido sobre os dados: ${REQUEST_LABEL[request.kind].toLowerCase()}`);
  await notifyPrivacyRequest(studentId);
  invalidateStudent(studentId);
}

/** Quem responde: a coordenação ou a gestão da escola, e a Secretaria, que responde pelos dados da rede. */
const canAnswerRequest = (user: SessionUser, student: { id: string; schoolId: string }) => canManageEnrollment(user, student) || canSetPrivacy(user);

export async function answerPrivacyRequest(user: SessionUser, requestId: string, input: { outcome: string; text: string }): Promise<void> {
  const prisma = await db();
  const request = await prisma.privacyRequest.findUnique({ where: { id: requestId }, include: { student: { select: studentFields } } });
  if (!request || !canAnswerRequest(user, request.student)) throw new UserError("Pedido não encontrado.", "not_found");
  const answer = readAnswer(input);
  if (answer.error !== undefined) throw new UserError(answer.error);
  const { count } = await prisma.privacyRequest.updateMany({ where: { id: requestId, status: "aberto" }, data: { ...answer, answeredAt: new Date(), answeredBy: user.name, answeredRole: user.role } });
  if (!count) throw new UserError("Este pedido já foi respondido.", "conflict");
  await recordChange(user, request.studentId, AUDIT_ACTION.recorded, `Resposta ao pedido sobre os dados: ${requestLabel(request.kind).toLowerCase()}`);
  await notifyFamily(request.studentId, "pedido_respondido", `/familia/${request.studentId}/privacidade#pedidos`);
  invalidateStudent(request.studentId);
}

export async function studentPrivacyRequests(studentId: string) {
  const prisma = await db();
  return prisma.privacyRequest.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: 20 });
}

/** Até quando a família abre a cópia liberada; nulo quando não há. */
export async function openCopyUntil(studentId: string): Promise<Date | null> {
  const prisma = await db();
  const request = await prisma.privacyRequest.findFirst({ where: { studentId, kind: "copia", status: "atendido" }, orderBy: { answeredAt: "desc" } });
  return request ? copyUntil(request) : null;
}

export async function loadDataCopy(studentId: string) {
  const prisma = await db();
  const student = await prisma.student.findUniqueOrThrow({
    where: { id: studentId },
    include: {
      school: { select: { name: true } }, profile: true, caseStudy: true, consent: true,
      plans: { include: { objectives: true, reviews: true } },
      diaryEntries: true, aeeSessions: true, assessments: true, reports: true, intersectorReports: { include: { trials: true } }, guidanceRequests: true, meetings: true, familyNotes: true, checkIns: true, schoolMessages: true,
      enrollment: true, timeline: true, privacyRequests: true, accessLogs: { orderBy: { createdAt: "desc" } },
      healthReports: { select: { fileName: true, createdAt: true, uploadedBy: true } },
      paperConsents: { select: { fileName: true, signedAt: true, guardianName: true } },
      materials: { select: { title: true, status: true, createdAt: true } },
      activities: { select: { title: true, status: true, createdAt: true } },
      adaptedTasks: { select: { title: true, createdAt: true } },
    },
  });
  return copySections(student);
}

/** Na Secretaria, que não vê nomes, o estudante aparece só pela escola. */
const shownName = (user: SessionUser, name: string) => (can(user.role, "seeNames") ? name : null);

const requestScope = (user: SessionUser) => ({ student: studentScopeWhere(user) });


export async function privacyCenter(user: SessionUser, now: Date = new Date()) {
  const prisma = await db();
  const settings = await privacySettings();
  const [requests, accesses, closed, eliminations] = await Promise.all([
    prisma.privacyRequest.findMany({ where: requestScope(user), include: { student: { select: studentFields } }, orderBy: { dueAt: "asc" }, take: 300 }),
    justifiedAccesses(user, new Date(now.getTime() - 90 * DAY_MS)),
    prisma.student.findMany({
      where: { status: { not: "ativo" }, ...studentScopeWhere(user) },
      select: { ...studentFields, enrollment: { where: { kind: "saida" }, orderBy: { createdAt: "desc" }, take: 1, select: { date: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.dataElimination.count({ where: user.schoolId ? { schoolId: user.schoolId } : {} }),
  ]);
  const row = ({ student, ...request }: (typeof requests)[number]) => ({
    ...request, authorName: can(user.role, "seeNames") ? request.authorName : null,
    student: { id: student.id, name: shownName(user, student.name), school: student.school.name },
    canAnswer: canAnswerRequest(user, student),
  });
  return {
    settings,
    open: requests.filter((request) => request.status === "aberto").map(row),
    answered: requests.filter((request) => request.status !== "aberto").sort((a, b) => (b.answeredAt?.getTime() ?? 0) - (a.answeredAt?.getTime() ?? 0)).slice(0, 30).map(row),
    accesses,
    closed: closed
      .map((student) => {
        const exitAt = student.enrollment[0]?.date ?? null;
        return { id: student.id, name: shownName(user, student.name), school: student.school.name, exitAt, guard: guardStatus(exitAt, settings.guardYears, now), canEliminate: canManageEnrollment(user, student) };
      })
      .sort((a, b) => (a.exitAt?.getTime() ?? Infinity) - (b.exitAt?.getTime() ?? Infinity)),
    eliminations,
  };
}

export type JustifiedAccess = { id: string; at: Date; actor: string; role: string; reason: string; student: { id: string; name: string | null; school: string } };

/** Cada vez que alguém sem acesso aos nomes abriu a ficha de um estudante, com o motivo que escreveu. */
export async function justifiedAccesses(user: SessionUser, since: Date | null): Promise<JustifiedAccess[]> {
  const prisma = await db();
  const logs = await prisma.accessLog.findMany({
    where: { action: AUDIT_ACTION.justifiedAccess, student: studentScopeWhere(user), ...(since ? { createdAt: { gte: since } } : {}) },
    include: { student: { select: studentFields } },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  return logs.map((log) => ({ id: log.id, at: log.createdAt, actor: log.actor, role: log.role, reason: log.detail ?? "", student: { id: log.student.id, name: shownName(user, log.student.name), school: log.student.school.name } }));
}

/** Elimina a ficha de quem saiu e já passou do prazo de guarda. Não tem volta; fica o registro, sem o nome. */
export async function eliminateStudentData(user: SessionUser, studentId: string, typedName: string): Promise<void> {
  const prisma = await db();
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { ...studentFields, enrollment: { where: { kind: "saida" }, orderBy: { createdAt: "desc" }, take: 1, select: { date: true } }, userLinks: { select: { userId: true } } },
  });
  if (!student || !canManageEnrollment(user, student)) throw new UserError("Estudante não encontrado.", "not_found");
  const { guardYears } = await privacySettings();
  const exitAt = student.enrollment[0]?.date ?? null;
  const guard = student.status === "ativo" ? null : guardStatus(exitAt, guardYears);
  if (!guard?.over || !exitAt || !guardYears) throw new UserError("O prazo de guarda deste estudante ainda não terminou.", "forbidden");
  if (!confirmsName(typedName, student.name)) throw new UserError("Escreva o nome completo do estudante, como está no cadastro.");
  const linked = student.userLinks.map((link) => link.userId);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.dataElimination.create({ data: { schoolId: student.schoolId, schoolName: student.school.name, exitAt, guardYears, doneBy: user.name, doneRole: user.role } });
    await tx.notification.deleteMany({ where: { studentId } });
    await tx.user.updateMany({ where: { studentId }, data: { studentId: null } });
    await tx.student.delete({ where: { id: studentId } });
    // A conta da família (ou do terapeuta) que só acompanhava este estudante deixa de entrar.
    const orphans = await tx.user.findMany({ where: { id: { in: linked }, role: { in: ["familia", "terapeuta"] }, studentLinks: { none: {} }, deactivatedAt: null }, select: { id: true } });
    const ids = orphans.map((account) => account.id);
    await tx.user.updateMany({ where: { id: { in: ids } }, data: { deactivatedAt: now } });
    await tx.session.deleteMany({ where: { userId: { in: ids } } });
  });
  invalidateStudent(studentId);
}

