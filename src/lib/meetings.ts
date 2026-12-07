import "server-only";
import { db } from "./prisma";
import { assertStudentTeam, type SessionUser } from "./auth";
import { AUDIT_ACTION, recordChange } from "./audit";
import { brDay } from "./dates";
import { dateFromInput } from "./form-data";
import { writeList } from "./format";
import { invalidateStudent } from "./invalidate";
import { readMeeting, type MeetingInput } from "./meetings-core";
import { notifyFamily, notifyPerson } from "./notifications";
import { can, rolesWith } from "./roles";
import { UserError } from "./user-error";

const LISTED = 30;

const meetingsPage = (studentId: string) => `/estudantes/${studentId}/reunioes`;

/** Quem pode ficar com o próximo passo: a equipe da escola do estudante. */
async function schoolTeam(schoolId: string) {
  const prisma = await db();
  return prisma.user.findMany({ where: { schoolId, role: { in: rolesWith("editRecord") }, deactivatedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}

export async function loadMeetings(studentId: string, schoolId: string) {
  const prisma = await db();
  const [meetings, team] = await Promise.all([
    prisma.meeting.findMany({ where: { studentId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: LISTED }),
    schoolTeam(schoolId),
  ]);
  return { meetings, team };
}

/** O convite que já passou e ainda não virou reunião, para começar o registro por ele. */
export async function invitationToRecord(studentId: string, messageId: string) {
  const prisma = await db();
  const message = await prisma.schoolMessage.findFirst({ where: { id: messageId, studentId, canceledAt: null, meetingAt: { not: null, lte: new Date() } } });
  if (!message || (await prisma.meeting.findUnique({ where: { messageId }, select: { id: true } }))) return null;
  return { id: message.id, date: brDay(message.meetingAt!) };
}

/** Os convites da lista que já viraram reunião. */
export async function recordedInvitations(studentId: string): Promise<Set<string>> {
  const prisma = await db();
  const rows = await prisma.meeting.findMany({ where: { studentId, messageId: { not: null } }, select: { messageId: true } });
  return new Set(rows.map((row) => row.messageId!));
}

/** O que a família vê no portal: as reuniões que a escola escolheu mostrar. */
export async function sharedMeetings(studentId: string) {
  const prisma = await db();
  return prisma.meeting.findMany({ where: { studentId, shared: true }, orderBy: { date: "desc" }, take: 3 });
}

type SaveInput = MeetingInput & { shared: boolean; messageId: string | null };

export async function saveMeeting(user: SessionUser, studentId: string, meetingId: string | null, input: SaveInput): Promise<void> {
  const prisma = await db();
  await assertStudentTeam(user, studentId);
  const student = await prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { status: true, schoolId: true } });
  if (student.status !== "ativo") throw new UserError("O acompanhamento está encerrado.");
  const current = meetingId ? await ownMeeting(user, meetingId) : null;
  if (meetingId && current?.studentId !== studentId) throw new UserError("Esta reunião não existe mais.", "not_found");
  const { data: read, problems } = { data: undefined, problems: undefined, ...readMeeting(input) };
  if (!read) throw new UserError("Confira os campos marcados.", "invalid", problems ?? []);

  const team = await schoolTeam(student.schoolId);
  const owner = read.step ? team.find((person) => person.id === read.step!.owner || person.name === read.step!.owner) ?? null : null;
  const step = read.step
    ? { nextStep: read.step.text, nextOwner: owner?.name ?? read.step.owner, nextOwnerId: owner?.id ?? null, nextDue: dateFromInput(read.step.due) }
    : { nextStep: null, nextOwner: null, nextOwnerId: null, nextDue: null, doneAt: null, doneBy: null };
  const data = { date: dateFromInput(read.date), participants: writeList(read.participants), agreed: read.agreed, shared: input.shared, ...step };
  if (current) await prisma.meeting.update({ where: { id: current.id }, data });
  else {
    const invitation = input.messageId ? await invitationToRecord(studentId, input.messageId) : null;
    await prisma.meeting.create({ data: { ...data, studentId, messageId: invitation?.id ?? null, authorId: user.id, authorName: user.name, authorRole: user.role } });
  }
  await recordChange(user, studentId, current ? AUDIT_ACTION.edited : AUDIT_ACTION.recorded, "Reunião");
  if (owner && owner.id !== user.id && owner.id !== current?.nextOwnerId) await notifyPerson(studentId, owner.id, "combinado_seu", meetingsPage(studentId));
  if (input.shared && !current?.shared) await notifyFamily(studentId, "reuniao_registrada", `/familia/${studentId}#combinados`);
  invalidateStudent(studentId);
}

/** Corrigir e apagar: quem registrou, a coordenação e a gestão. */
export const canEditMeeting = (user: Pick<SessionUser, "id" | "role">, meeting: { authorId: string }) => meeting.authorId === user.id || can(user.role, "management");

async function findMeeting(user: SessionUser, meetingId: string) {
  const prisma = await db();
  const meeting = await prisma.meeting.findUnique({ where: { id: meetingId } });
  if (!meeting) throw new UserError("Esta reunião não existe mais.", "not_found");
  await assertStudentTeam(user, meeting.studentId);
  return meeting;
}

async function ownMeeting(user: SessionUser, meetingId: string) {
  const meeting = await findMeeting(user, meetingId);
  if (!canEditMeeting(user, meeting)) throw new UserError("Só quem registrou a reunião, a coordenação e a gestão podem mudá-la.", "forbidden");
  return meeting;
}

export async function deleteMeeting(user: SessionUser, meetingId: string): Promise<void> {
  const prisma = await db();
  const meeting = await ownMeeting(user, meetingId);
  await prisma.meeting.delete({ where: { id: meetingId } });
  await recordChange(user, meeting.studentId, AUDIT_ACTION.deleted, "Reunião");
  invalidateStudent(meeting.studentId);
}

export async function setAgreementDone(user: SessionUser, meetingId: string, done: boolean): Promise<void> {
  const prisma = await db();
  const meeting = await findMeeting(user, meetingId);
  if (!meeting.nextStep) throw new UserError("Esta reunião não tem um próximo passo.");
  await prisma.meeting.update({ where: { id: meetingId }, data: done ? { doneAt: new Date(), doneBy: user.name } : { doneAt: null, doneBy: null } });
  await recordChange(user, meeting.studentId, AUDIT_ACTION.changed, done ? "Combinado da reunião: feito" : "Combinado da reunião: reaberto");
  invalidateStudent(meeting.studentId);
}
