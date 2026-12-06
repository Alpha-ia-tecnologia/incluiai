import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { AUDIT_ACTION, auditEntry } from "./audit";
import { invalidateStudent } from "./invalidate";
import { UserError } from "./user-error";
import { isStepDirection, paceEstimate, stepHistoryText, stepLevels, stepProposal, type StepDirection, type StepProposal } from "./objective-step";

type StepObjective = { id: string; currentSupport: number; stepSupport: number | null; targetSupport: number };

export type StepHistoryItem = { id: string; text: string; reason: string; authorName: string; createdAt: Date };

/** O degrau de um objetivo: onde a equipe trabalha, o que a atividade mira, a proposta dos registros, o ritmo e o histórico. */
export type StepBox = {
  step: number;
  aim: number;
  target: number;
  lessons: number;
  proposal: StepProposal | null;
  pace: { weeks: number; text: string } | null;
  history: StepHistoryItem[];
};

export async function objectiveStepBoxes(objectives: readonly StepObjective[]): Promise<Map<string, StepBox>> {
  const boxes = new Map<string, StepBox>();
  if (!objectives.length) return boxes;
  const prisma = await db();
  const ids = objectives.map((objective) => objective.id);
  const [entries, changes] = await Promise.all([
    prisma.diaryEntry.findMany({ where: { objectiveId: { in: ids } }, select: { objectiveId: true, date: true, createdAt: true, supportLevel: true } }),
    prisma.objectiveStep.findMany({ where: { objectiveId: { in: ids } }, orderBy: { createdAt: "desc" } }),
  ]);
  for (const objective of objectives) {
    const lessons = entries.filter((entry) => entry.objectiveId === objective.id).map((entry) => ({ date: entry.date, recordedAt: entry.createdAt, supportLevel: entry.supportLevel }));
    const history = changes.filter((change) => change.objectiveId === objective.id);
    const levels = stepLevels(objective);
    boxes.set(objective.id, {
      ...levels,
      lessons: lessons.length,
      proposal: stepProposal(lessons, { step: levels.step, target: levels.target, since: history[0]?.createdAt ?? null }),
      pace: paceEstimate(lessons, levels.target),
      history: history.map((change) => ({ id: change.id, text: stepHistoryText(change), reason: change.reason, authorName: change.authorName, createdAt: change.createdAt })),
    });
  }
  return boxes;
}

/** A proposta dos registros para o objetivo de uma aula recém-registrada (só objetivo ativo de plano ativo). */
export async function lessonStepProposal(studentId: string, objectiveId: string | null): Promise<StepProposal | null> {
  if (!objectiveId) return null;
  const prisma = await db();
  const objective = await prisma.objective.findFirst({ where: { id: objectiveId, status: "ativo", plan: { studentId, status: "ativo" } } });
  if (!objective) return null;
  return (await objectiveStepBoxes([objective])).get(objective.id)?.proposal ?? null;
}

/**
 * A equipe decide a proposta com um toque: subir ou descer muda o degrau de trabalho; manter fica no histórico
 * e a próxima proposta espera 3 aulas novas. A decisão confere a proposta de agora, não a da tela.
 */
export async function decideObjectiveStep(user: SessionUser, studentId: string, objectiveId: string, direction: StepDirection) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  if (!isStepDirection(direction)) throw new UserError("Decisão de degrau inválida.");
  const objective = await prisma.objective.findFirst({ where: { id: objectiveId, status: "ativo", plan: { studentId, status: "ativo" } } });
  if (!objective) throw new UserError("Objetivo não encontrado no plano ativo deste estudante.", "not_found");
  const proposal = (await objectiveStepBoxes([objective])).get(objective.id)?.proposal ?? null;
  if (!proposal || proposal.direction === "manter" || (direction !== "manter" && direction !== proposal.direction)) {
    throw new UserError("A proposta de degrau mudou com os registros. Confira de novo.", "conflict");
  }
  const toLevel = direction === "manter" ? proposal.from : proposal.to;
  const change = { direction, fromLevel: proposal.from, toLevel };
  await prisma.$transaction([
    prisma.objectiveStep.create({ data: { objectiveId: objective.id, ...change, reason: proposal.reason, authorName: user.name, authorRole: user.role } }),
    ...(toLevel === proposal.from ? [] : [prisma.objective.update({ where: { id: objective.id }, data: { stepSupport: toLevel } })]),
    prisma.accessLog.create({ data: { studentId, ...auditEntry(user, AUDIT_ACTION.changed, `Degrau de apoio do objetivo: ${stepHistoryText(change).toLowerCase()}`) } }),
  ]);
  invalidateStudent(studentId);
}
