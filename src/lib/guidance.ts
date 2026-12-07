import "server-only";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { AUDIT_ACTION, recordChange } from "./audit";
import { studentConsent } from "./consent";
import { readGuidanceRequest, guidanceItems, trialOutcome, type TrialOutcome } from "./guidance-core";
import { invalidateStudent } from "./invalidate";
import { notifyTherapists } from "./notifications";
import { therapistRecipients } from "./notices";
import { DIMENSIONS } from "./scale";
import { UserError } from "./user-error";
import { withoutCodes } from "./without-codes";

const LISTED = 12;

/** As orientações do estudante, com o que a escola testou de cada uma. */
export async function studentGuidance(studentId: string) {
  const prisma = await db();
  return prisma.intersectorReport.findMany({ where: { studentId }, include: { trials: true }, orderBy: { createdAt: "desc" }, take: LISTED });
}

export async function guidanceRequests(studentId: string) {
  const prisma = await db();
  return prisma.guidanceRequest.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: LISTED });
}

/** Os objetivos em andamento, para o terapeuta que a família autorizou a vê-los. */
export async function therapistGoals(studentId: string): Promise<{ id: string; area: string; text: string }[]> {
  if (!(await studentConsent(studentId)).therapistGoals) return [];
  const prisma = await db();
  const objectives = await prisma.objective.findMany({ where: { status: "ativo", plan: { studentId, status: "ativo" } }, orderBy: { createdAt: "asc" }, select: { id: true, description: true, dimension: true } });
  return objectives.map((objective) => ({ id: objective.id, area: DIMENSIONS[objective.dimension] ?? "Objetivo", text: withoutCodes(objective.description) }));
}

/** A página Terapeuta da ficha: se dá para pedir, o que foi pedido e as orientações. */
export async function loadTherapistSide(studentId: string) {
  const [consent, therapists, requests, reports] = await Promise.all([studentConsent(studentId), therapistRecipients(studentId), guidanceRequests(studentId), studentGuidance(studentId)]);
  return { authorized: consent.therapistLink, hasTherapist: therapists.length > 0, requests, reports };
}

export async function requestGuidance(user: SessionUser, studentId: string, input: string): Promise<void> {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const { status } = await prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { status: true } });
  if (status !== "ativo") throw new UserError("O acompanhamento está encerrado.");
  if (!(await studentConsent(studentId)).therapistLink) throw new UserError("A família ainda não autorizou a conexão com o terapeuta.", "forbidden");
  const request = readGuidanceRequest(input);
  if (request.error !== undefined) throw new UserError(request.error);
  await prisma.guidanceRequest.create({ data: { studentId, text: request.text, authorId: user.id, authorName: user.name, authorRole: user.role } });
  await recordChange(user, studentId, AUDIT_ACTION.sent, "Pedido de orientação ao terapeuta");
  await notifyTherapists(studentId, "pedido_orientacao", `/terapeuta?estudante=${studentId}`);
  invalidateStudent(studentId);
}

export async function withdrawGuidanceRequest(user: SessionUser, requestId: string): Promise<void> {
  const prisma = await db();
  const request = await prisma.guidanceRequest.findUnique({ where: { id: requestId } });
  if (!request) return;
  await assertStudentTeam(user, request.studentId);
  const { count } = await prisma.guidanceRequest.deleteMany({ where: { id: requestId, answeredAt: null } });
  if (!count) throw new UserError("O terapeuta já respondeu a este pedido.");
  await recordChange(user, request.studentId, AUDIT_ACTION.deleted, "Pedido de orientação ao terapeuta");
  invalidateStudent(request.studentId);
}

/** Marca (ou, com o mesmo resultado, desmarca) o que a escola viu ao testar um item da orientação. */
export async function markTrial(user: SessionUser, reportId: string, item: string, value: string): Promise<void> {
  const prisma = await db();
  const report = await prisma.intersectorReport.findUnique({ where: { id: reportId } });
  const outcome: TrialOutcome | null = trialOutcome(value);
  if (!report || !outcome || !guidanceItems(report).includes(item)) throw new UserError("Esta orientação não existe mais.", "not_found");
  await assertStudentTeam(user, report.studentId);
  const key = { reportId_item: { reportId, item } };
  const current = await prisma.guidanceTrial.findUnique({ where: key });
  if (current?.outcome === outcome) {
    await prisma.guidanceTrial.deleteMany({ where: { id: current.id } });
  } else {
    const data = { outcome, byName: user.name, byRole: user.role, at: new Date() };
    await prisma.guidanceTrial.upsert({ where: key, create: { reportId, item, ...data }, update: data });
    // Um aviso por leitura: quem ainda não abriu o anterior não recebe outro a cada toque.
    await notifyTherapists(report.studentId, "escola_testou", `/terapeuta?estudante=${report.studentId}#relatorios`, { onePending: true });
  }
  invalidateStudent(report.studentId);
}
