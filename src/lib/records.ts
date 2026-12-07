import { revalidatePath } from "next/cache";
import { notifyFamily, notifyTeam } from "./notifications";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { canAccessStudent, isFamilyActivity, isFamilyOf, isTherapistOf } from "./policy";
import { can } from "./roles";
import { withoutSupportCodes } from "./without-codes";
import { CASE_STUDY_REQUIRED_MESSAGE, isCaseStudyConcluded } from "./case-study";
import { nextReviewProblem, reviewOnTime } from "./plan-lifecycle";
import { brDay, dayEnd, dayFromInput, dayStart, formatDateShort } from "./dates";
import { AUDIT_ACTION, auditEntry, recordChange } from "./audit";
import { invalidateStudent } from "./invalidate";
import { studentConsent } from "./consent";
import { UserError } from "./user-error";
import { OBJECTIVE_FOLLOWERS, OBJECTIVE_STATUS, type AeeSessionStatus } from "./scale";
import { dueFromWeeks, objectiveDueProblem, weeksUntil } from "./objective-deadline";
import { REVIEW_CHOICE, REVIEW_PROBLEM, carriedInput, openObjectives, reviewDecisions, reviewSummaryText } from "./plan-review";
import { LESSON_EDIT_DAYS, asksAttendance, canChangeLesson, lessonDate, lessonProblems, missedLesson, missingAnswers, type SavedLesson } from "./lesson-log";
import { saveAeeSession } from "./aee-sessions";
import { stepsFor } from "./support-steps";
import { validBnccCode } from "./bncc";
import { buildObjectiveDescription } from "./objective";
import { homeActivityNote } from "./user-journey";
import { PlanProposalSchema } from "./agents/schemas";
import type { PlanDocuments } from "./plan-documents";
import type { ProfileData } from "./functional-profile";

export async function assertCaseStudyConcluded(studentId: string) {
  const prisma = await db();
  const caseStudy = await prisma.caseStudy.findUnique({ where: { studentId }, select: { status: true } });
  if (!isCaseStudyConcluded(caseStudy)) throw new UserError(CASE_STUDY_REQUIRED_MESSAGE, "conflict");
}

export type DiaryEntryInput = {
  objectiveId?: string | null;
  activityId?: string | null;
  participation: string;
  supportLevel: number;
  criterionMet: string;
  note?: string | null;
  whatWorked?: string | null;
  recommendation?: string | null;
  authorRole: string;
  /** Dia da aula (AAAA-MM-DD), até 30 dias para trás; sem ele, a aula é de hoje. */
  lessonDay?: string | null;
  /** Frequência do AEE no mesmo envio (só quando o registro pergunta): realizado, falta ou cancelamento. */
  attendance?: string | null;
  reason?: string | null;
};

// As respostas de um registro de aula, conferidas: as mesmas regras ao registrar e ao corrigir.
async function lessonFields(studentId: string, input: DiaryEntryInput, now: Date) {
  const prisma = await db();
  const supportLevel = Math.round(Number(input.supportLevel));
  const authorRole = input.authorRole.trim().slice(0, 60);
  const problems = lessonProblems({ participation: input.participation, supportLevel, criterionMet: input.criterionMet, authorRole, lessonDay: input.lessonDay, attendance: input.attendance, reason: input.reason }, now);
  if (problems.length) throw new UserError(missingAnswers(problems.length), "invalid", problems);
  const objectiveId = input.objectiveId || null;
  const activityId = input.activityId || null;
  if (objectiveId) {
    const objective = await prisma.objective.findFirst({ where: { id: objectiveId, plan: { studentId } }, select: { id: true } });
    if (!objective) throw new UserError("Objetivo não encontrado para este estudante.", "not_found");
  }
  if (activityId) {
    const activity = await prisma.activity.findFirst({ where: { id: activityId, studentId }, select: { id: true } });
    if (!activity) throw new UserError("Atividade não encontrada para este estudante.", "not_found");
  }
  return {
    objectiveId,
    activityId,
    date: lessonDate(input.lessonDay, now) ?? now,
    participation: input.participation,
    supportLevel,
    criterionMet: input.criterionMet,
    note: input.note?.trim() || null,
    whatWorked: input.whatWorked?.trim() || null,
    recommendation: input.recommendation?.trim() || null,
    authorRole,
  };
}

/**
 * Registra a aula e, quando o registro pergunta, a frequência do AEE do mesmo dia. Com falta ou
 * cancelamento não houve aula: fica só a frequência, com o motivo.
 */
export async function saveDiaryEntry(user: SessionUser, studentId: string, input: DiaryEntryInput): Promise<{ objectiveId: string | null; attendance: AeeSessionStatus | null; day: string }> {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const attendance = input.attendance || null;
  if (attendance && !asksAttendance(user.role, input.authorRole.trim())) {
    throw new UserError("A frequência do AEE é registrada por quem escreve como professor(a) do AEE.", "forbidden");
  }
  const now = new Date();
  if (missedLesson(attendance)) {
    const problems = lessonProblems({ participation: "", supportLevel: Number.NaN, criterionMet: "", authorRole: input.authorRole, lessonDay: input.lessonDay, attendance, reason: input.reason }, now);
    if (problems.length) throw new UserError(missingAnswers(problems.length), "invalid", problems);
    const day = brDay(lessonDate(input.lessonDay, now) ?? now);
    await saveAeeSession(user, studentId, { date: day, status: attendance, reason: input.reason ?? "", note: "" });
    invalidateStudent(studentId);
    return { objectiveId: null, attendance, day };
  }
  const fields = await lessonFields(studentId, input, now);
  const entry = await prisma.diaryEntry.create({ data: { studentId, ...fields, authorId: user.id, authorName: user.name } });
  if (fields.activityId) {
    await prisma.activity.update({ where: { id: fields.activityId }, data: { status: "aplicada" } });
  }
  await recordChange(user, studentId, AUDIT_ACTION.recorded, "Registro de aula");
  const day = brDay(entry.date);
  // Mais de uma aula no dia: o atendimento já realizado fica como está (com a observação de quem o registrou).
  if (attendance === "realizado") {
    const sameDay = await prisma.aeeSession.findFirst({ where: { studentId, date: { gte: dayStart(day), lte: dayEnd(day) } }, select: { status: true } });
    if (sameDay?.status !== "realizado") await saveAeeSession(user, studentId, { date: day, status: "realizado", reason: "", note: "" });
  }
  invalidateStudent(studentId);
  return { objectiveId: entry.objectiveId, attendance: attendance === "realizado" ? "realizado" : null, day };
}

const LESSON_LOCKED = `Só quem fez o registro pode corrigir ou excluir, até ${LESSON_EDIT_DAYS} dias depois de salvar.`;

/** O registro que a pessoa ainda pode corrigir ou excluir; senão, a recusa com o motivo. */
export async function changeableLesson(user: SessionUser, studentId: string, entryId: string, now: Date = new Date()) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const entry = await prisma.diaryEntry.findFirst({ where: { id: entryId, studentId } });
  if (!entry) throw new UserError("Registro não encontrado para este estudante.", "not_found");
  if (!canChangeLesson(entry, user.id, now)) throw new UserError(LESSON_LOCKED, "forbidden");
  return entry;
}

export async function updateDiaryEntry(user: SessionUser, studentId: string, entryId: string, input: DiaryEntryInput) {
  const prisma = await db();
  const now = new Date();
  const entry = await changeableLesson(user, studentId, entryId, now);
  const fields = await lessonFields(studentId, input, now);
  // Hoje, ao corrigir, é o dia do envio original: a hora da aula não muda só por corrigir.
  const date = brDay(fields.date) === brDay(entry.date) ? entry.date : fields.date;
  await prisma.diaryEntry.update({ where: { id: entryId }, data: { ...fields, date, editedAt: now } });
  if (fields.activityId && fields.activityId !== entry.activityId) {
    await prisma.activity.update({ where: { id: fields.activityId }, data: { status: "aplicada" } });
  }
  await recordChange(user, studentId, AUDIT_ACTION.edited, `Registro de aula de ${formatDateShort(date)} (corrigido)`);
  invalidateStudent(studentId);
}

export async function deleteDiaryEntry(user: SessionUser, studentId: string, entryId: string) {
  const prisma = await db();
  const entry = await changeableLesson(user, studentId, entryId);
  await prisma.diaryEntry.delete({ where: { id: entryId } });
  await recordChange(user, studentId, AUDIT_ACTION.deleted, `Registro de aula de ${formatDateShort(entry.date)}`);
  invalidateStudent(studentId);
}

export async function savedLesson(user: SessionUser, studentId: string, objectiveId: string | null): Promise<SavedLesson> {
  if (!objectiveId) return { objectiveId: null, steps: null };
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const [objective, entries] = await Promise.all([
    prisma.objective.findFirst({ where: { id: objectiveId, plan: { studentId } }, select: { id: true, targetSupport: true } }),
    prisma.diaryEntry.findMany({ where: { studentId, objectiveId }, select: { id: true, date: true, supportLevel: true, participation: true, objectiveId: true } }),
  ]);
  return { objectiveId, steps: objective ? stepsFor(objective, entries) : null };
}

export async function saveProfile(user: SessionUser, studentId: string, profile: ProfileData) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  await prisma.functionalProfile.upsert({ where: { studentId }, create: { studentId, ...profile }, update: profile });
  await recordChange(user, studentId, AUDIT_ACTION.edited, "Perfil funcional");
  invalidateStudent(studentId);
}

export async function saveFamilyNote(user: SessionUser, studentId: string, note: string, author: string) {
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true, schoolId: true } });
  if (!student || !canAccessStudent(user, student) || !(can(user.role, "pedagogical") || can(user.role, "familyPortal"))) {
    throw new UserError("Você não tem permissão para registrar observações deste estudante.", "forbidden");
  }
  const text = note.trim();
  if (!text) throw new UserError("Escreva o que aconteceu.");
  const saved = await prisma.familyNote.create({ data: { studentId, note: text, author: author.trim() || "Família" } });
  // A família lê "A escola vai ver": a equipe recebe o aviso no sino (e por e-mail, se escolheu).
  if (can(user.role, "familyPortal")) await notifyTeam(studentId, "familia_conquista", `/estudantes/${studentId}/familia#contou`);
  invalidateStudent(studentId);
  return saved;
}

export async function recordHomeActivity(user: SessionUser, activityId: string) {
  const prisma = await db();
  const activity = await prisma.activity.findUnique({ where: { id: activityId }, select: { studentId: true, title: true, context: true, status: true } });
  if (!activity || !isFamilyOf(user, activity.studentId) || !isFamilyActivity(activity)) {
    throw new UserError("Você não tem permissão para esta ação.", "forbidden");
  }
  await prisma.familyNote.create({ data: { studentId: activity.studentId, note: homeActivityNote(activity.title), author: "Família" } });
  // A família lê "A escola foi avisada": a equipe recebe o aviso.
  await notifyTeam(activity.studentId, "atividade_casa_feita", `/estudantes/${activity.studentId}/atividades`);
  invalidateStudent(activity.studentId);
  revalidatePath("/jornada");
}

export type IntersectorReportInput = {
  communication: string;
  accessResources: string;
  positioning?: string | null;
  facilitators: string;
  schoolGuidance: string;
  strategiesToTry: string;
  sharedGoals: string;
};

export async function saveIntersectorReport(user: SessionUser, studentId: string, input: IntersectorReportInput) {
  const prisma = await db();
  if (!isTherapistOf(user, studentId)) {
    throw new UserError("Só o terapeuta vinculado ao estudante pode enviar orientações.", "forbidden");
  }
  if (!(await studentConsent(studentId)).therapistLink) throw new UserError("A família ainda não autorizou a conexão com o terapeuta.", "forbidden");
  const report = await prisma.intersectorReport.create({
    data: { studentId, authorName: user.name, ...input, positioning: input.positioning?.trim() || null },
  });
  await prisma.timelineEvent.create({
    data: { studentId, type: "atendimento", title: "Relatório de Articulação Intersetorial", description: `Registrado por ${user.name} (rede de saúde).` },
  });
  await recordChange(user, studentId, AUDIT_ACTION.created, "Relatório de articulação intersetorial");
  await prisma.guidanceRequest.updateMany({ where: { studentId, answeredAt: null }, data: { answeredAt: new Date() } });
  await notifyTeam(studentId, "terapeuta_relatorio", `/estudantes/${studentId}/terapeuta`);
  invalidateStudent(studentId);
  return report;
}

export async function setObjectiveStatus(user: SessionUser, studentId: string, objectiveId: string, status: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  if (!Object.hasOwn(OBJECTIVE_STATUS, status)) throw new UserError("Situação inválida.");
  const objective = await prisma.objective.findFirst({ where: { id: objectiveId, plan: { studentId } } });
  if (!objective) throw new UserError("Objetivo não encontrado para este estudante.", "not_found");
  await prisma.objective.update({ where: { id: objectiveId }, data: { status } });
  await recordChange(user, studentId, AUDIT_ACTION.changed, `Objetivo: ${OBJECTIVE_STATUS[status].label.toLowerCase()}`);
  if (status === "alcancado") {
    await prisma.timelineEvent.create({ data: { studentId, type: "conquista", title: "Objetivo alcançado", description: withoutSupportCodes(objective.description) } });
  }
  invalidateStudent(studentId);
  return objective;
}

export async function decideActivity(user: SessionUser, studentId: string, activityId: string, decision: "aceita" | "rejeitada", reason?: string | null) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const activity = await prisma.activity.findFirst({ where: { id: activityId, studentId } });
  if (!activity) throw new UserError("Atividade não encontrada para este estudante.", "not_found");
  const decided = { decidedBy: user.name, decidedAt: new Date() };
  const updated = await prisma.activity.update({
    where: { id: activityId },
    data: decision === "aceita" ? { status: "aceita", rejectReason: null, ...decided } : { status: "rejeitada", rejectReason: reason?.trim() || "Sem motivo informado", ...decided },
  });
  await recordChange(user, studentId, decision === "aceita" ? AUDIT_ACTION.accepted : AUDIT_ACTION.declined, `Atividade: ${activity.title}`);
  invalidateStudent(studentId);
  return updated;
}

type ObjectiveInput = {
  action: string;
  condition: string;
  criterion: string;
  deadlineWeeks: number;
  currentSupport: number;
  targetSupport: number;
  dimension: string;
  bnccCode?: string | null;
  /** Quem acompanha: AEE, sala comum ou os dois (padrão). */
  followedBy?: string;
};

const followedByOf = (value: string | undefined) => (OBJECTIVE_FOLLOWERS as readonly string[]).includes(value ?? "") ? value! : "ambos";

const objectiveRow = (studentName: string, objective: ObjectiveInput, now: Date = new Date()) => ({
  action: objective.action,
  condition: objective.condition,
  criterion: objective.criterion,
  deadlineWeeks: objective.deadlineWeeks,
  description: buildObjectiveDescription({ studentName, ...objective }),
  bnccCode: validBnccCode(objective.bnccCode),
  dimension: objective.dimension,
  currentSupport: objective.currentSupport,
  targetSupport: objective.targetSupport,
  followedBy: followedByOf(objective.followedBy),
  dueAt: dueFromWeeks(objective.deadlineWeeks, now),
});

type NewPlan = {
  initialSituation: string;
  reviewDate: string;
  documents: PlanDocuments;
  proposalObjectives?: number[];
  /** Objetivos que ficaram abertos num plano encerrado, trazidos para o plano novo. */
  carryObjectives?: string[];
};

/** Os objetivos abertos de planos encerrados do estudante, cada um com o apoio da última aula. */
async function carriedObjectiveInputs(studentId: string, ids: string[]) {
  if (!ids.length) return [];
  const prisma = await db();
  const found = await prisma.objective.findMany({ where: { id: { in: ids }, plan: { studentId, status: "encerrado" } }, orderBy: { createdAt: "asc" } });
  const open = openObjectives(found);
  if (open.length !== new Set(ids).size) throw new UserError("Um dos objetivos do plano anterior não foi encontrado ou já foi encerrado.", "not_found");
  const lessons = await prisma.diaryEntry.findMany({ where: { objectiveId: { in: open.map((objective) => objective.id) } }, orderBy: { date: "desc" }, select: { objectiveId: true, supportLevel: true } });
  const latest = new Map<string, number>();
  for (const lesson of lessons) if (lesson.objectiveId && !latest.has(lesson.objectiveId)) latest.set(lesson.objectiveId, lesson.supportLevel);
  return open.map((objective) => carriedInput(objective, latest.get(objective.id) ?? null));
}

export async function createStudentPlan(user: SessionUser, studentId: string, plan: NewPlan) {
  const prisma = await db();
  const student = await assertStudentTeam(user, studentId);
  await assertCaseStudyConcluded(studentId);
  const active = await prisma.plan.findFirst({ where: { studentId, status: "ativo" }, select: { id: true } });
  if (active) throw new UserError("Já existe um plano ativo para este estudante. Revise ou encerre o plano atual antes de criar outro.", "conflict");
  const initialSituation = plan.initialSituation.trim();
  if (!initialSituation) throw new UserError("Informe o que o estudante já consegue fazer.");
  const reviewDate = dayFromInput(plan.reviewDate);
  if (!reviewDate) throw new UserError("Informe quando a equipe vai revisar o plano.");
  const draft = plan.proposalObjectives ? await prisma.planDraft.findUnique({ where: { studentId } }) : null;
  if (plan.proposalObjectives && !draft) throw new UserError("A proposta não foi encontrada. Gere uma nova proposta.", "not_found");
  const proposal = draft ? PlanProposalSchema.parse(JSON.parse(draft.content)) : null;
  const proposed = proposal ? (plan.proposalObjectives ?? []).map((index) => proposal.objectives[index]).filter(Boolean) : [];
  const carried = await carriedObjectiveInputs(studentId, plan.carryObjectives ?? []);
  const objectives = [...proposed, ...carried];

  await prisma.plan.create({
    data: {
      studentId,
      status: "ativo",
      initialSituation,
      ...plan.documents,
      reviewDate,
      objectives: { create: objectives.map((objective) => objectiveRow(student.name, objective)) },
    },
  });
  if (draft) await prisma.planDraft.delete({ where: { studentId } });
  await prisma.timelineEvent.create({
    data: {
      studentId,
      type: "plano",
      title: "PAEE e PEI elaborados",
      description: [
        draft
          ? `Plano criado a partir de proposta ${draft.source === "ia" ? "dos agentes de IA" : "do motor de regras"}, revisada pela equipe, com ${proposed.length} objetivo(s).`
          : "Plano de ensino criado a partir do estudo de caso.",
        carried.length ? `${carried.length} ${carried.length === 1 ? "objetivo trazido" : "objetivos trazidos"} do plano anterior.` : "",
      ].filter(Boolean).join(" "),
    },
  });
  await recordChange(user, studentId, AUDIT_ACTION.created, draft ? "Plano individual (a partir de proposta)" : "Plano individual (preenchido pela equipe)");
  invalidateStudent(studentId);
}

export async function discardPlanProposal(user: SessionUser, studentId: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  await prisma.planDraft.deleteMany({ where: { studentId } });
  await recordChange(user, studentId, AUDIT_ACTION.edited, "Proposta de plano descartada");
  invalidateStudent(studentId);
}

export async function addPlanObjective(user: SessionUser, studentId: string, planId: string, objective: ObjectiveInput) {
  const prisma = await db();
  const student = await assertStudentTeam(user, studentId);
  const plan = await prisma.plan.findFirst({ where: { id: planId, studentId }, select: { id: true } });
  if (!plan) throw new UserError("Plano não encontrado para este estudante.", "not_found");
  if (!objective.action || !objective.condition || !objective.criterion) {
    throw new UserError("Ação, condição e critério são obrigatórios para um objetivo observável.");
  }
  if (objective.bnccCode && !validBnccCode(objective.bnccCode)) throw new UserError("Código da BNCC não encontrado. Escolha a habilidade pela busca.");
  const created = await prisma.objective.create({ data: { planId, ...objectiveRow(student.name, objective) }, select: { id: true } });
  await recordChange(user, studentId, AUDIT_ACTION.created, "Objetivo do plano de ensino");
  invalidateStudent(studentId);
  return created.id;
}

/**
 * Ajustar um objetivo do plano ativo: a frase, quem acompanha, até quando e os degraus de apoio.
 * Com `reactivate`, o objetivo em revisão (ou alcançado) volta a ser trabalhado.
 */
export async function adjustPlanObjective(user: SessionUser, studentId: string, objectiveId: string, input: Omit<ObjectiveInput, "deadlineWeeks"> & { dueDay: string; reactivate: boolean }, now: Date = new Date()) {
  const prisma = await db();
  const student = await assertStudentTeam(user, studentId);
  const objective = await prisma.objective.findFirst({ where: { id: objectiveId, plan: { studentId, status: "ativo" } } });
  if (!objective) throw new UserError("Objetivo não encontrado no plano ativo deste estudante.", "not_found");
  if (!input.action || !input.condition || !input.criterion) throw new UserError("Ação, condição e critério são obrigatórios para um objetivo observável.");
  if (input.bnccCode && !validBnccCode(input.bnccCode)) throw new UserError("Código da BNCC não encontrado. Escolha a habilidade pela busca.");
  const dueAt = dayFromInput(input.dueDay) ?? new Date(Number.NaN);
  const dueProblem = objectiveDueProblem(dueAt, now);
  if (dueProblem) throw new UserError(dueProblem, "invalid", [{ field: "dueDay", message: dueProblem }]);
  const deadlineWeeks = weeksUntil(objective.createdAt, dueAt);
  const status = input.reactivate ? "ativo" : objective.status;
  await prisma.objective.update({
    where: { id: objective.id },
    data: { ...objectiveRow(student.name, { ...input, deadlineWeeks }, now), dueAt, status },
  });
  await recordChange(user, studentId, AUDIT_ACTION.edited, `Objetivo ajustado: ${input.action}`);
  if (status !== objective.status) await recordChange(user, studentId, AUDIT_ACTION.changed, `Objetivo: ${OBJECTIVE_STATUS[status].label.toLowerCase()}`);
  invalidateStudent(studentId);
}

// Planos anteriores à orientação do INEP não tinham autoria nem todo o conteúdo mínimo.
/** O que o registro de acesso diz quando o PAEE e o PEI são salvos (o rascunho do formulário confere quem salvou depois). */
export const PLAN_DOCUMENTS_DETAIL = "PAEE e PEI do plano de ensino";

export async function savePlanDocuments(user: SessionUser, studentId: string, planId: string, documents: PlanDocuments) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const plan = await prisma.plan.findFirst({ where: { id: planId, studentId, status: "ativo" }, select: { id: true } });
  if (!plan) throw new UserError("Plano ativo não encontrado para este estudante.", "not_found");
  await prisma.plan.update({ where: { id: plan.id }, data: documents });
  await recordChange(user, studentId, AUDIT_ACTION.edited, PLAN_DOCUMENTS_DETAIL);
  invalidateStudent(studentId);
  revalidatePath("/dossie");
}

/**
 * Revisão do plano guiada: cada objetivo aberto recebe manter, ajustar ou alcançado (`choice` lê a escolha do formulário),
 * a situação de cada um muda junto, e o resumo sai montado das escolhas, com o que mais a equipe decidiu no fim.
 */
export async function reviewStudentPlan(user: SessionUser, studentId: string, planId: string, input: { notes: string; nextReviewDate: string; choice: (name: string) => string | null }) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const plan = await prisma.plan.findFirst({ where: { id: planId, studentId, status: "ativo" }, select: { id: true, reviewDate: true, objectives: { orderBy: { createdAt: "asc" } } } });
  if (!plan) throw new UserError("Plano ativo não encontrado para este estudante.", "not_found");
  const open = openObjectives(plan.objectives);
  const { decisions, problems } = reviewDecisions(open, input.choice);
  if (problems.length) throw new UserError(REVIEW_PROBLEM.choice, "invalid", problems);
  const summary = reviewSummaryText(decisions, input.notes);
  if (!summary) throw new UserError(REVIEW_PROBLEM.summary, "invalid", [{ field: "summary", message: REVIEW_PROBLEM.summary }]);
  const nextReviewDate = dayFromInput(input.nextReviewDate) ?? new Date(Number.NaN);
  const problem = nextReviewProblem(nextReviewDate);
  if (problem) throw new UserError(problem);
  const now = new Date();
  const onTime = reviewOnTime(now, plan.reviewDate);
  const changed = decisions.flatMap((decision) => {
    const objective = open.find((item) => item.id === decision.id)!;
    const status = REVIEW_CHOICE[decision.choice].status;
    return status === objective.status ? [] : [{ objective, status }];
  });
  await prisma.$transaction([
    prisma.planReview.create({ data: { planId, reviewedAt: now, dueDate: plan.reviewDate, onTime, summary, nextReviewDate, reviewerName: user.name, reviewerRole: user.role } }),
    prisma.plan.update({ where: { id: planId }, data: { reviewDate: nextReviewDate, reviewedAt: now } }),
    ...changed.flatMap(({ objective, status }) => [
      prisma.objective.update({ where: { id: objective.id }, data: { status } }),
      prisma.accessLog.create({ data: { studentId, ...auditEntry(user, AUDIT_ACTION.changed, `Objetivo: ${OBJECTIVE_STATUS[status].label.toLowerCase()}`) } }),
      ...(status === "alcancado" ? [prisma.timelineEvent.create({ data: { studentId, type: "conquista", title: "Objetivo alcançado", description: withoutSupportCodes(objective.description) } })] : []),
    ]),
    prisma.timelineEvent.create({ data: { studentId, type: "plano", title: "Plano revisado", description: `${onTime ? "Revisão no prazo" : "Revisão fora do prazo"}. ${summary}`.slice(0, 600) } }),
    prisma.accessLog.create({ data: { studentId, ...auditEntry(user, AUDIT_ACTION.reviewed, "Plano individual") } }),
  ]);
  await notifyFamily(studentId, "plano_revisado", `/familia/${studentId}`);
  invalidateStudent(studentId);
}

export async function closeStudentPlan(user: SessionUser, studentId: string, planId: string, reason: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const text = reason.trim();
  if (!text) throw new UserError("Diga por que o plano está sendo encerrado.");
  const plan = await prisma.plan.findFirst({ where: { id: planId, studentId, status: "ativo" }, select: { id: true } });
  if (!plan) throw new UserError("Plano ativo não encontrado para este estudante.", "not_found");
  const now = new Date();
  await prisma.$transaction([
    prisma.plan.update({ where: { id: planId }, data: { status: "encerrado", closedAt: now, closedReason: text.slice(0, 300) } }),
    prisma.timelineEvent.create({ data: { studentId, type: "plano", title: "Plano encerrado", description: text.slice(0, 600) } }),
    prisma.accessLog.create({ data: { studentId, ...auditEntry(user, AUDIT_ACTION.closed, "Plano individual") } }),
  ]);
  invalidateStudent(studentId);
}
