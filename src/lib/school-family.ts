import "server-only";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { AUDIT_ACTION, recordChange } from "./audit";
import { studentHasFamilyAccount } from "./accounts";
import { readList } from "./format";
import { invalidateStudent } from "./invalidate";
import { notifyAuthorAndTeam, notifyFamily } from "./notifications";
import { isFamilyOf } from "./policy";
import { answerProblem, readMessage, readReply, toldList, type MessageInput } from "./school-family-core";
import { UserError } from "./user-error";

const LISTED = 20;

const portalMessages = (studentId: string) => `/familia/${studentId}#recados`;
const teamPage = (studentId: string, part: string) => `/estudantes/${studentId}/familia#${part}`;

export async function schoolMessages(studentId: string) {
  const prisma = await db();
  return prisma.schoolMessage.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: LISTED });
}

/** A página Família da ficha: os recados, o que a família contou e se ela tem acesso ao portal. */
export async function loadSchoolFamily(studentId: string) {
  const prisma = await db();
  const [messages, notes, checkIns, hasAccount] = await Promise.all([
    schoolMessages(studentId),
    prisma.familyNote.findMany({ where: { studentId }, orderBy: { date: "desc" }, take: LISTED }),
    prisma.familyCheckIn.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: LISTED }),
    studentHasFamilyAccount(studentId),
  ]);
  return { messages, hasAccount, told: toldList(notes, checkIns.map((item) => ({ ...item, answers: readList(item.answers) }))).slice(0, LISTED) };
}

export async function sendMessage(user: SessionUser, studentId: string, input: MessageInput): Promise<void> {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const { status } = await prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { status: true } });
  if (status !== "ativo") throw new UserError("O acompanhamento está encerrado: a família não recebe mais recados.");
  const message = readMessage(input);
  if (message.error !== undefined) throw new UserError(message.error);
  await prisma.schoolMessage.create({ data: { studentId, ...message, authorId: user.id, authorName: user.name, authorRole: user.role } });
  await recordChange(user, studentId, AUDIT_ACTION.sent, message.meetingAt ? "Convite de reunião à família" : "Recado à família");
  await notifyFamily(studentId, message.meetingAt ? "reuniao_marcada" : "recado_escola", portalMessages(studentId));
  invalidateStudent(studentId);
}

async function teamMessage(user: SessionUser, messageId: string) {
  const prisma = await db();
  const message = await prisma.schoolMessage.findUnique({ where: { id: messageId } });
  if (!message) throw new UserError("Este recado não existe mais.", "not_found");
  await assertStudentTeam(user, message.studentId);
  return message;
}

/** Desfaz um recado: a reunião fica como cancelada, e a família é avisada; o recado sem resposta some. */
export async function withdrawMessage(user: SessionUser, messageId: string): Promise<void> {
  const prisma = await db();
  const message = await teamMessage(user, messageId);
  if (message.canceledAt) return;
  if (message.meetingAt) {
    if (message.meetingAt <= new Date()) throw new UserError("Esta reunião já passou.");
    await prisma.schoolMessage.update({ where: { id: messageId }, data: { canceledAt: new Date() } });
    await recordChange(user, message.studentId, AUDIT_ACTION.changed, "Reunião com a família cancelada");
    await notifyFamily(message.studentId, "reuniao_cancelada", portalMessages(message.studentId));
  } else {
    const { count } = await prisma.schoolMessage.deleteMany({ where: { id: messageId, answer: null } });
    if (!count) throw new UserError("A família já respondeu a este recado. Para corrigir, mande outro.");
    await recordChange(user, message.studentId, AUDIT_ACTION.deleted, "Recado à família");
  }
  invalidateStudent(message.studentId);
}

export async function answerMessage(user: SessionUser, messageId: string, answer: string): Promise<void> {
  const prisma = await db();
  const message = await prisma.schoolMessage.findUnique({ where: { id: messageId } });
  if (!message || !isFamilyOf(user, message.studentId)) throw new UserError("Só a família do estudante responde ao recado.", "forbidden");
  const problem = answerProblem(message, answer);
  if (problem) throw new UserError(problem);
  if (message.answer === answer) return;
  await prisma.schoolMessage.update({ where: { id: messageId }, data: { answer, answeredAt: new Date(), answeredBy: user.name } });
  // "Ciente" só fica na lista; a resposta da reunião muda a agenda da escola, e a equipe é avisada.
  if (message.meetingAt) await notifyAuthorAndTeam(message.studentId, message.authorId, "recado_respondido", teamPage(message.studentId, "recados"));
  invalidateStudent(message.studentId);
}

/** "Visto pela escola", com uma resposta curta quando há. */
export async function acknowledgeTold(user: SessionUser, kind: "conquista" | "semana", id: string, replyInput: string | null): Promise<void> {
  const prisma = await db();
  const found = kind === "conquista"
    ? await prisma.familyNote.findUnique({ where: { id }, select: { studentId: true } })
    : await prisma.familyCheckIn.findUnique({ where: { id }, select: { studentId: true } });
  if (!found) throw new UserError("Este registro não existe mais.", "not_found");
  await assertStudentTeam(user, found.studentId);
  const answer = replyInput === null ? null : readReply(replyInput);
  if (answer?.error !== undefined) throw new UserError(answer.error);
  const data = { seenAt: new Date(), seenBy: user.name, ...(answer ? { reply: answer.reply } : {}) };
  if (kind === "conquista") await prisma.familyNote.update({ where: { id }, data });
  else await prisma.familyCheckIn.update({ where: { id }, data });
  if (answer) await notifyFamily(found.studentId, "escola_respondeu", `/familia/${found.studentId}#contar`);
  invalidateStudent(found.studentId);
}

/** A família abriu o material aprovado: a escola vê na galeria. Vale a primeira vez. */
export async function markMaterialOpened(materialId: string): Promise<void> {
  const prisma = await db();
  await prisma.material.updateMany({ where: { id: materialId, familyOpenedAt: null }, data: { familyOpenedAt: new Date() } });
}
