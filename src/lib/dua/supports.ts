import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "../prisma";
import { assertStudentTeam, studentForbidden, type SessionUser } from "../auth";
import { UserError } from "../user-error";
import { canWorkWithStudent } from "../policy";
import { can } from "../roles";
import { parseJson, readList } from "../format";
import { BARRIERS, CHANNELS, supportInfo } from "../scale";
import { withoutSupportCodes } from "../without-codes";
import { CASE_STUDY_FIELDS, parseCaseStudy } from "../case-study";
import {
  BARRIER_STATUSES, STUDENT_VOICE_KINDS, VOICE_ORIGINS, supportProblems,
  type DuaSupportData, type PlanLink, type ProfileRef, type StudentVoiceEntry,
} from "./domain";
import { planningAccess, type PlanningAccess } from "./access";
import { audit, clip, loadPlanningFor } from "./shared";
import { AUDIT_ACTION, recordChange } from "../audit";

const CASE_STUDY_REFS = ["barreiras", "potencialidades", "aprendeMelhor", "gostaEscola", "achaDificil", "comoSeSente", "comunicacaoEscola", "recursos"];

const list = (value: string | null | undefined) => readList(value).filter(Boolean).join(", ");

export async function profileReferences(user: SessionUser, studentId: string): Promise<ProfileRef[]> {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const [profile, caseStudy] = await Promise.all([
    prisma.functionalProfile.findUnique({ where: { studentId } }),
    prisma.caseStudy.findUnique({ where: { studentId } }),
  ]);
  const refs: ProfileRef[] = [];
  if (profile) {
    const at = profile.updatedAt.toISOString();
    const source = "Como aprende (perfil funcional)";
    const add = (field: string, label: string, value: string) => { if (value.trim()) refs.push({ field: `perfil.${field}`, label, value, source, updatedAt: at, version: `perfil@${at}` }); };
    const sensory = Object.entries(parseJson<Record<string, string>>(profile.sensoryProfile, {})).filter(([, level]) => level && level !== "tipica").map(([sense, level]) => `${sense}: ${level === "hiper" ? "mais sensível" : "menos sensível"}`).join(", ");
    add("expressiveChannel", "Como se expressa", CHANNELS[profile.expressiveChannel] ?? profile.expressiveChannel);
    add("receptiveChannel", "Como compreende melhor", CHANNELS[profile.receptiveChannel] ?? profile.receptiveChannel);
    add("commandSteps", "Instruções que compreende", `${profile.commandSteps} etapa(s) por vez`);
    add("attentionMinutes", "Tempo de atenção na tarefa", `${profile.attentionMinutes} minutos`);
    add("taskToleranceMinutes", "Tolerância à tarefa", `${profile.taskToleranceMinutes} minutos`);
    add("readingSupport", "Apoio na leitura", supportInfo(profile.readingSupport).label);
    add("writingSupport", "Apoio na escrita", supportInfo(profile.writingSupport).label);
    add("mathSupport", "Apoio em matemática", supportInfo(profile.mathSupport).label);
    add("groupWork", "Apoio no trabalho em grupo", supportInfo(profile.groupWork).label);
    add("fineMotor", "Apoio na coordenação fina", supportInfo(profile.fineMotor).label);
    add("organization", "Apoio na organização", supportInfo(profile.organization).label);
    add("sensoryProfile", "Perfil sensorial", sensory);
    add("calmingStrategies", "O que ajuda a se regular", list(profile.calmingStrategies));
    add("triggers", "O que pode desorganizar", list(profile.triggers));
    add("interests", "Interesses", list(profile.interests));
    add("barriers", "Barreiras ativas", readList(profile.barriers).map((item) => BARRIERS[item] ?? item).join(", "));
    add("strengths", "Potencialidades", profile.strengths ?? "");
  }
  if (caseStudy) {
    const at = caseStudy.updatedAt.toISOString();
    const source = caseStudy.status === "concluido" ? "Estudo de caso (concluído)" : "Estudo de caso (em elaboração)";
    const content = parseCaseStudy(caseStudy.content);
    for (const key of CASE_STUDY_REFS) {
      const field = CASE_STUDY_FIELDS.find((item) => item.key === key);
      const value = content[key]?.trim();
      if (field && value) refs.push({ field: `estudo.${key}`, label: field.label, value: value.replace(/;\s*/g, ", "), source, updatedAt: at, version: `estudo@${at}` });
    }
  }
  return refs;
}

export async function planObjectives(user: SessionUser, studentId: string) {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const objectives = await prisma.objective.findMany({
    where: { plan: { studentId, status: "ativo" } },
    select: { id: true, planId: true, description: true, status: true },
    orderBy: { createdAt: "asc" },
  });
  return objectives;
}

export type SupportInput = {
  barrierDescription: string;
  barrierStatus: string;
  support: string;
  purpose: string;
  usageContext: string;
  profileFields: string[];
  objectiveIds: string[];
  individualObjectiveText: string;
  individualObjectiveJustification: string;
  individualObjectiveId: string;
};

async function buildSupportData(user: SessionUser, studentId: string, input: SupportInput, previous: DuaSupportData | null, authorKind: "professor" | "colaboracao"): Promise<DuaSupportData> {
  const available = await profileReferences(user, studentId);
  const profileRefs = available.filter((ref) => input.profileFields.includes(ref.field));
  const objectives = await planObjectives(user, studentId);
  const byId = new Map(objectives.map((item) => [item.id, item]));
  const planLinks: PlanLink[] = [...new Set(input.objectiveIds)].filter((id) => byId.has(id)).map((id) => ({ kind: "objetivo", planId: byId.get(id)!.planId, objectiveId: id, description: withoutSupportCodes(byId.get(id)!.description) }));
  if (input.objectiveIds.some((id) => id && !byId.has(id))) throw new UserError("Um dos objetivos escolhidos não pertence ao plano deste estudante.");
  const individualText = clip(input.individualObjectiveText, 600);
  if (input.individualObjectiveId && !byId.has(input.individualObjectiveId)) throw new UserError("O objetivo individual precisa ser do plano deste estudante.");
  return {
    barrier: { description: clip(input.barrierDescription, 600), status: BARRIER_STATUSES.includes(input.barrierStatus as never) ? (input.barrierStatus as DuaSupportData["barrier"]["status"]) : "prevista" },
    support: clip(input.support, 1200),
    purpose: clip(input.purpose, 600),
    usageContext: clip(input.usageContext, 300),
    profileRefs,
    planLinks,
    studentVoice: previous?.studentVoice ?? [],
    individualObjective: individualText ? { text: individualText, justification: clip(input.individualObjectiveJustification, 600), objectiveId: input.individualObjectiveId || null } : null,
    origin: previous?.origin ?? { kind: authorKind },
  };
}

export async function createSupport(user: SessionUser, planningId: string, studentId: string, input: SupportInput) {
  const prisma = await db();
  const { planning, access } = await loadPlanningFor(user, planningId, "read");
  const student = await assertStudentTeam(user, studentId);
  const data = await buildSupportData(user, studentId, input, null, access.owner ? "professor" : "colaboracao");
  const problems = supportProblems(data);
  if (!data.support && !data.barrier.description) throw new UserError("Descreva ao menos a barreira ou o apoio planejado.", "invalid", problems);
  const support = await prisma.duaSupport.create({
    data: { planningId, studentId, data: JSON.stringify(data), responsibleId: user.id, responsibleName: user.name, createdById: user.id, createdByName: user.name },
  });
  await audit(user, planningId, "planejou apoio individual", "apoio", { objectId: support.id });
  await recordChange(user, student.id, AUDIT_ACTION.created, `Apoio individual na atividade com DUA "${planning.title}"`);
  return support.id;
}

const supportRights = (user: SessionUser, access: PlanningAccess, responsibleId: string) => {
  const responsible = responsibleId === user.id;
  return { edit: access.edit || responsible, validate: access.validate || (responsible && can(user.role, "validateDua")) };
};

async function loadSupportFor(user: SessionUser, supportId: string, need: "edit" | "validate") {
  const prisma = await db();
  const support = await prisma.duaSupport.findUnique({ where: { id: supportId }, include: { planning: true, student: { select: { id: true, schoolId: true, name: true } } } });
  if (!support) throw new UserError("Apoio não encontrado.", "not_found");
  const access = planningAccess(user, support.planning);
  if (!access.read || !canWorkWithStudent(user, support.student)) throw new UserError("Apoio não encontrado.", "not_found");
  if (!supportRights(user, access, support.responsibleId)[need]) throw studentForbidden();
  return { support, access, data: parseJson<DuaSupportData>(support.data, null as never) };
}

export async function updateSupport(user: SessionUser, supportId: string, revision: number, input: SupportInput) {
  const prisma = await db();
  const { support, access, data: previous } = await loadSupportFor(user, supportId, "edit");
  const data = await buildSupportData(user, support.studentId, input, previous, access.owner ? "professor" : "colaboracao");
  const updated = await prisma.duaSupport.updateMany({ where: { id: supportId, revision }, data: { data: JSON.stringify(data), state: "rascunho", validatedAt: null, validatedById: null, validatedByName: null, revision: { increment: 1 } } });
  if (!updated.count) throw new UserError("Outro profissional alterou este apoio agora há pouco. Atualize a página e confira antes de salvar.", "conflict");
  await audit(user, support.planningId, "editou apoio individual", "apoio", { objectId: supportId });
  await recordChange(user, support.studentId, AUDIT_ACTION.edited, `Apoio individual na atividade com DUA "${support.planning.title}"`);
}

export async function validateSupport(user: SessionUser, supportId: string, revision: number) {
  const prisma = await db();
  const { support, data } = await loadSupportFor(user, supportId, "validate");
  const problems = supportProblems(data);
  if (problems.length) throw new UserError("Ainda falta completar o apoio para validar.", "invalid", problems);
  const updated = await prisma.duaSupport.updateMany({ where: { id: supportId, revision }, data: { state: "validado", validatedAt: new Date(), validatedById: user.id, validatedByName: user.name, revision: { increment: 1 } } });
  if (!updated.count) throw new UserError("Outro profissional alterou este apoio agora há pouco. Atualize a página e confira antes de validar.", "conflict");
  await audit(user, support.planningId, "validou apoio individual", "apoio", { objectId: supportId });
  await recordChange(user, support.studentId, AUDIT_ACTION.edited, `Apoio individual validado na atividade com DUA "${support.planning.title}"`);
}

export async function addStudentVoice(user: SessionUser, supportId: string, entry: Omit<StudentVoiceEntry, "id">) {
  const prisma = await db();
  const { support, data } = await loadSupportFor(user, supportId, "edit");
  if (!STUDENT_VOICE_KINDS.includes(entry.kind) || !VOICE_ORIGINS.includes(entry.origin)) throw new UserError("Escolha o tipo e a origem da informação.");
  const text = clip(entry.text, 600);
  const context = clip(entry.context, 300);
  if (!text || !context || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw new UserError("Registre o que foi dito ou mostrado, o contexto e a data.");
  const next: DuaSupportData = { ...data, studentVoice: [...data.studentVoice, { id: randomUUID(), kind: entry.kind, text, context, origin: entry.origin, date: entry.date }].slice(-40) };
  await prisma.duaSupport.update({ where: { id: supportId }, data: { data: JSON.stringify(next), revision: { increment: 1 } } });
  await recordChange(user, support.studentId, AUDIT_ACTION.edited, `Participação do estudante registrada na atividade com DUA "${support.planning.title}"`);
}

export async function removeStudentVoice(user: SessionUser, supportId: string, entryId: string) {
  const prisma = await db();
  const { support, data } = await loadSupportFor(user, supportId, "edit");
  const next: DuaSupportData = { ...data, studentVoice: data.studentVoice.filter((item) => item.id !== entryId) };
  await prisma.duaSupport.update({ where: { id: supportId }, data: { data: JSON.stringify(next), revision: { increment: 1 } } });
  await recordChange(user, support.studentId, AUDIT_ACTION.edited, `Registro de participação revisado na atividade com DUA "${support.planning.title}"`);
}

export type SupportView = {
  id: string;
  planningId: string;
  planningTitle: string;
  student: { id: string; name: string };
  data: DuaSupportData;
  state: "rascunho" | "validado";
  revision: number;
  responsibleName: string;
  validatedByName: string | null;
  validatedAt: Date | null;
  updatedAt: Date;
  canEdit: boolean;
  canValidate: boolean;
  canOpenPlanning: boolean;
};

function viewOf(user: SessionUser, row: { id: string; planningId: string; data: string; state: string; revision: number; responsibleId: string; responsibleName: string; validatedByName: string | null; validatedAt: Date | null; updatedAt: Date; planning: { title: string; ownerId: string; schoolId: string | null; sharing: string; collaborators: string }; student: { id: string; name: string } }): SupportView {
  const access = planningAccess(user, row.planning);
  const rights = supportRights(user, access, row.responsibleId);
  return {
    id: row.id,
    planningId: row.planningId,
    planningTitle: row.planning.title,
    student: row.student,
    data: parseJson<DuaSupportData>(row.data, null as never),
    state: row.state as SupportView["state"],
    revision: row.revision,
    responsibleName: row.responsibleName,
    validatedByName: row.validatedByName,
    validatedAt: row.validatedAt,
    updatedAt: row.updatedAt,
    canEdit: access.read && rights.edit,
    canValidate: access.read && rights.validate,
    canOpenPlanning: access.read,
  };
}

export async function listSupports(user: SessionUser, planningId: string): Promise<SupportView[]> {
  const prisma = await db();
  await loadPlanningFor(user, planningId, "read");
  const rows = await prisma.duaSupport.findMany({
    where: { planningId },
    include: { planning: { select: { title: true, ownerId: true, schoolId: true, sharing: true, collaborators: true } }, student: { select: { id: true, name: true, schoolId: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.filter((row) => canWorkWithStudent(user, row.student)).map((row) => viewOf(user, { ...row, student: { id: row.student.id, name: row.student.name } }));
}

export async function listStudentSupports(user: SessionUser, studentId: string): Promise<SupportView[]> {
  const prisma = await db();
  const student = await assertStudentTeam(user, studentId);
  const rows = await prisma.duaSupport.findMany({
    where: { studentId },
    include: { planning: { select: { title: true, ownerId: true, schoolId: true, sharing: true, collaborators: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((row) => viewOf(user, { ...row, student: { id: student.id, name: student.name } }));
}

export async function getSupport(user: SessionUser, supportId: string): Promise<SupportView> {
  const prisma = await db();
  const row = await prisma.duaSupport.findUnique({
    where: { id: supportId },
    include: { planning: { select: { title: true, ownerId: true, schoolId: true, sharing: true, collaborators: true } }, student: { select: { id: true, name: true, schoolId: true } } },
  });
  if (!row || !canWorkWithStudent(user, row.student) || !planningAccess(user, row.planning).read) throw new UserError("Apoio não encontrado.", "not_found");
  return viewOf(user, { ...row, student: { id: row.student.id, name: row.student.name } });
}
