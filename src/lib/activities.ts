import "server-only";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { AUDIT_ACTION, recordChange } from "./audit";
import { canAccessSchool } from "./policy";
import { can } from "./roles";
import { UserError } from "./user-error";
import { invalidateStudent } from "./invalidate";
import { studentAI } from "./agents/capabilities";
import { ILLUSTRATION } from "./agents/descriptors";
import { buildActivityCards, saveSuggestedActivities } from "./agents/generate";
import type { AgentReport } from "./agents/types";
import { assertImagesAllowed, createActivityImage } from "./images/save";
import { activityRow } from "./activity-engine";
import { ACTIVITY_CONTEXTS } from "./pedagogy-rules";
import { activityText, adjustProblems, adjustment, type ActivityText } from "./activity-adjust";
import { writeList } from "./format";

export type ActivityRequest = { objectiveId: string; lessonTopic: string; withImages: boolean };

export async function generateActivities(user: SessionUser, studentId: string, request: ActivityRequest, report?: AgentReport) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const student = await prisma.student.findUniqueOrThrow({ where: { id: studentId }, include: { profile: true } });
  const objective = await prisma.objective.findFirst({ where: { id: request.objectiveId, plan: { studentId } } });
  if (!objective) throw new UserError("Objetivo de outro estudante.");
  const { profile } = student;
  if (!profile) throw new UserError("Preencha o perfil funcional antes de gerar atividades.");

  const withImages = request.withImages && (await studentAI(studentId)).images;
  if (withImages) report?.({ agent: ILLUSTRATION, phase: "queued" });
  const cards = await buildActivityCards({ student, profile, objective, lessonTopic: request.lessonTopic }, report);
  const created = await saveSuggestedActivities(studentId, objective.id, cards, request.lessonTopic);
  invalidateStudent(studentId);
  if (!withImages) return { cards, created, images: null };

  report?.({ agent: ILLUSTRATION, phase: "start" });
  const results = await Promise.allSettled(created.map((activity) => createActivityImage(activity.id, "sequencia", user)));
  report?.({ agent: ILLUSTRATION, phase: "end" });
  for (const result of results) {
    if (result.status === "rejected") console.error("[imagens] falha ao gerar imagem da atividade:", result.reason);
  }
  return { cards, created, images: results.filter((result) => result.status === "fulfilled").length };
}

export async function generateClassActivities(user: SessionUser, schoolId: string, className: string, lessonTopic: string): Promise<string[]> {
  const prisma = await db();
  if (!schoolId || !className) throw new UserError("Selecione a turma.");
  if (!can(user.role, "editRecord") || !canAccessSchool(user, schoolId)) throw new UserError("Você não tem permissão para planejar com esta turma.", "forbidden");
  const students = await prisma.student.findMany({
    where: { schoolId, className, status: "ativo" },
    include: {
      profile: true,
      plans: { where: { status: "ativo" }, include: { objectives: { where: { status: "ativo" }, take: 1 } } },
    },
  });
  const done: string[] = [];
  for (const student of students) {
    const { profile } = student;
    const objective = student.plans[0]?.objectives[0];
    if (!profile || !objective) continue;
    await saveSuggestedActivities(student.id, objective.id, await buildActivityCards({ student, profile, objective, lessonTopic }), lessonTopic);
    invalidateStudent(student.id);
    done.push(student.id);
  }
  return done;
}

async function assertOwnActivity(user: SessionUser, studentId: string, activityId: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const activity = await prisma.activity.findFirst({ where: { id: activityId, studentId }, select: { id: true } });
  if (!activity) throw new UserError("Atividade não encontrada.", "not_found");
}

export async function illustrateActivity(user: SessionUser, studentId: string, activityId: string, kind: string) {
  await assertOwnActivity(user, studentId, activityId);
  await assertImagesAllowed(studentId);
  await createActivityImage(activityId, kind.trim().slice(0, 500) || "sequencia", user);
  invalidateStudent(studentId);
}

export async function removeActivityImage(user: SessionUser, studentId: string, activityId: string) {
  const prisma = await db();
  await assertOwnActivity(user, studentId, activityId);
  const removed = await prisma.activityImage.deleteMany({ where: { activityId } });
  if (removed.count) await recordChange(user, studentId, AUDIT_ACTION.deleted, "Imagem de apoio da atividade");
  invalidateStudent(studentId);
}

const decidedBy = (user: SessionUser) => ({ decidedBy: user.name, decidedAt: new Date() });

async function studentActivity(user: SessionUser, studentId: string, activityId: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const activity = await prisma.activity.findFirst({ where: { id: activityId, studentId } });
  if (!activity) throw new UserError("Atividade não encontrada para este estudante.", "not_found");
  return activity;
}

/**
 * Trocar uma sugestão: entra outra para o mesmo lugar (sala comum, AEE ou casa), com o mesmo objetivo e
 * o mesmo conteúdo da turma, e a recusada fica como rejeitada, com o motivo. Com a IA, só o agente
 * daquele lugar e o revisor trabalham; sem ela, as regras dão o próximo formato ou interesse ainda não sugerido.
 */
export async function replaceActivity(user: SessionUser, studentId: string, activityId: string, reason: string): Promise<string> {
  const prisma = await db();
  const activity = await studentActivity(user, studentId, activityId);
  if (activity.status !== "sugerida") throw new UserError("Esta sugestão já foi avaliada. Atualize a página.");
  const context = ACTIVITY_CONTEXTS.find((item) => item === activity.context);
  const [student, objective] = await Promise.all([
    prisma.student.findUniqueOrThrow({ where: { id: studentId }, include: { profile: true } }),
    activity.objectiveId ? prisma.objective.findUnique({ where: { id: activity.objectiveId } }) : null,
  ]);
  if (!context || !student.profile || !objective) throw new UserError("Esta sugestão não tem mais o objetivo ou o perfil de que a troca precisa. Prepare novas sugestões.");
  const suggested = await prisma.activity.findMany({ where: { studentId, objectiveId: objective.id, context }, select: { title: true } });
  const cards = await buildActivityCards(
    { student, profile: student.profile, objective, lessonTopic: activity.lessonTopic ?? "" },
    undefined,
    { context, title: activity.title, reason, suggested: suggested.map((item) => item.title) },
  );
  const card = cards.find((item) => item.context === context);
  if (!card) throw new UserError("Não foi possível preparar outra sugestão agora. Tente de novo.");
  const created = await prisma.$transaction(async (tx) => {
    const declined = await tx.activity.updateMany({
      where: { id: activity.id, status: "sugerida" },
      data: { status: "rejeitada", rejectReason: reason || "Trocada por outra sugestão", ...decidedBy(user) },
    });
    if (!declined.count) throw new UserError("Esta sugestão já foi avaliada. Atualize a página.");
    return tx.activity.create({ data: { studentId, objectiveId: objective.id, lessonTopic: activity.lessonTopic, ...activityRow(card) }, select: { id: true } });
  });
  await recordChange(user, studentId, AUDIT_ACTION.declined, `Atividade: ${activity.title} (trocada por outra sugestão)`);
  invalidateStudent(studentId);
  return created.id;
}

/** Ajustar antes de usar: a equipe muda o texto, a sugestão como veio fica guardada, e a atividade fica escolhida. */
export async function adjustActivity(user: SessionUser, studentId: string, activityId: string, text: ActivityText) {
  const prisma = await db();
  const activity = await studentActivity(user, studentId, activityId);
  if (activity.status !== "sugerida" && activity.status !== "aceita") throw new UserError("Só dá para ajustar uma atividade que ainda não foi aplicada.");
  const problems = adjustProblems(text);
  if (problems.length) throw new UserError(problems.length === 1 ? "Falta 1 ajuste para salvar:" : `Faltam ${problems.length} ajustes para salvar:`, "invalid", problems);
  const { original } = adjustment(activity, text);
  const adjusted = Boolean(original);
  const edited = JSON.stringify(activityText(activity)) !== JSON.stringify(text);
  await prisma.activity.update({
    where: { id: activity.id },
    data: {
      title: text.title,
      durationMinutes: text.durationMinutes,
      materials: writeList(text.materials),
      steps: writeList(text.steps),
      responseForm: text.responseForm,
      successCriterion: text.successCriterion,
      planB: text.planB,
      original,
      adjustedBy: adjusted ? user.name : null,
      adjustedAt: adjusted ? new Date() : null,
      status: "aceita",
      rejectReason: null,
      ...(activity.status === "sugerida" ? decidedBy(user) : {}),
    },
  });
  if (activity.status === "sugerida") await recordChange(user, studentId, AUDIT_ACTION.accepted, `Atividade: ${text.title}`);
  if (edited) await recordChange(user, studentId, AUDIT_ACTION.edited, `Atividade ajustada pela equipe: ${text.title}`);
  invalidateStudent(studentId);
}

/** Usar de novo: a atividade aplicada volta a ser escolhida, para registrar outra aula com ela. */
export async function reuseActivity(user: SessionUser, studentId: string, activityId: string) {
  const prisma = await db();
  const activity = await studentActivity(user, studentId, activityId);
  if (activity.status !== "aplicada") throw new UserError("Só uma atividade já aplicada pode ser usada de novo.");
  await prisma.activity.update({ where: { id: activity.id }, data: { status: "aceita", ...decidedBy(user) } });
  await recordChange(user, studentId, AUDIT_ACTION.accepted, `Atividade usada de novo: ${activity.title}`);
  invalidateStudent(studentId);
}
