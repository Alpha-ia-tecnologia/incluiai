import "server-only";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { AUDIT_ACTION, auditEntry } from "./audit";
import { calendarDay, dayFromInput, brDay } from "./dates";
import { EXIT_REASONS, TO_FILL, exitReason, incompleteWhere, isToFill, missingFields, nextGrade, type EnrollmentKind, type YearTurnChoice, type YearTurnCounts } from "./enrollment";
import { GRADES_BY_STAGE } from "./form-options";
import { invalidateStudent } from "./invalidate";
import { notifySchool } from "./notifications";
import { canManageEnrollment, canWorkWithStudent, studentScopeWhere } from "./policy";
import { roleLabel } from "./roles";
import { readStudentRecord, type StudentFields } from "./student-record";
import { UserError } from "./user-error";

// A vida escolar: editar o cadastro, completar o que veio do Censo, transferir, encerrar, voltar e virar o ano.

async function studentFor(user: SessionUser, studentId: string, { managing }: { managing: boolean }) {
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, include: { school: { select: { id: true, name: true } } } });
  if (!student || !canWorkWithStudent(user, student)) throw new UserError("Estudante não encontrado.", "not_found");
  if (managing && !canManageEnrollment(user, student)) throw new UserError("Só a coordenação ou a gestão da escola muda a matrícula.", "forbidden");
  return student;
}

const eventData = (user: SessionUser, kind: EnrollmentKind, schoolId: string, fields: { toSchoolId?: string; reason?: string; detail?: string | null; date?: Date } = {}) =>
  ({ kind, schoolId, ...fields, authorName: user.name, authorRole: roleLabel(user.role) });

const stageOfGrade = (gradeYear: string) => Object.entries(GRADES_BY_STAGE).find(([, grades]) => grades.includes(gradeYear))?.[0];

const EDITED: Record<string, string> = {
  name: "nome", birthDate: "nascimento", stage: "etapa", gradeYear: "ano", className: "turma", shift: "turno", guardianName: "responsável",
  guardianPhone: "telefone", aeeFrequency: "frequência do AEE", accessibilityNotes: "acessibilidade", supportProfessional: "profissional de apoio",
};

export async function updateStudent(user: SessionUser, studentId: string, fields: StudentFields): Promise<void> {
  const prisma = await db();
  const student = await studentFor(user, studentId, { managing: false });
  // O que o Censo não disse pode continuar "A informar" até a escola saber.
  const keep = (key: "gradeYear" | "className" | "shift" | "guardianName") => fields[key].trim() || (isToFill(student[key]) ? TO_FILL : "");
  const { record, problems } = readStudentRecord({ ...fields, gradeYear: keep("gradeYear"), className: keep("className"), shift: keep("shift"), guardianName: keep("guardianName") });
  if (!record) throw new UserError("Revise os dados obrigatórios antes de salvar.", "invalid", problems);
  const before = { ...student, birthDate: calendarDay(student.birthDate) } as Record<string, unknown>;
  const changed = Object.entries(record).filter(([key, value]) => (before[key] ?? null) !== (value ?? null)).map(([key]) => EDITED[key] ?? key);
  if (!changed.length) return;
  await prisma.student.update({
    where: { id: studentId },
    data: {
      ...record,
      birthDate: dayFromInput(record.birthDate)!,
      accessLogs: { create: auditEntry(user, AUDIT_ACTION.edited, `Cadastro: ${changed.join(", ")}`) },
    },
  });
  invalidateStudent(studentId);
}

const incompleteScope = (user: SessionUser) => ({ status: "ativo", AND: [studentScopeWhere(user), incompleteWhere] });

export async function countIncomplete(user: SessionUser): Promise<number> {
  const prisma = await db();
  return prisma.student.count({ where: incompleteScope(user) });
}

export async function incompleteStudents(user: SessionUser) {
  const prisma = await db();
  return prisma.student.findMany({
    where: incompleteScope(user),
    select: { id: true, name: true, birthDate: true, gradeYear: true, className: true, shift: true, guardianName: true, guardianPhone: true, schoolId: true, school: { select: { name: true } } },
    orderBy: [{ school: { name: "asc" } }, { name: "asc" }],
  });
}

/** Grava o que foi preenchido em cada linha; o que ficou em branco continua a completar. */
export async function completeRegistries(user: SessionUser, read: (name: string) => string): Promise<{ saved: number; left: number }> {
  const prisma = await db();
  const students = (await incompleteStudents(user)).filter((student) => canWorkWithStudent(user, student));
  let saved = 0;
  for (const student of students) {
    const filled = Object.fromEntries(
      missingFields(student).map((field) => [field, read(`${field}-${student.id}`).replace(/\s+/g, " ").trim().slice(0, field === "guardianName" ? 120 : 40)] as const).filter(([, value]) => value && !isToFill(value)),
    );
    const guardianPhone = student.guardianPhone ? "" : read(`guardianPhone-${student.id}`).trim().slice(0, 40);
    const names = Object.keys(filled).map((key) => EDITED[key]).concat(guardianPhone ? [EDITED.guardianPhone] : []);
    if (!names.length) continue;
    const stage = filled.gradeYear ? stageOfGrade(filled.gradeYear) : undefined;
    await prisma.student.update({
      where: { id: student.id },
      data: {
        ...filled, ...(stage ? { stage } : {}), ...(guardianPhone ? { guardianPhone } : {}),
        accessLogs: { create: auditEntry(user, AUDIT_ACTION.edited, `Cadastro: ${names.join(", ")}`) },
      },
    });
    invalidateStudent(student.id);
    saved += 1;
  }
  if (!saved) throw new UserError("Preencha pelo menos um campo antes de salvar.");
  return { saved, left: await countIncomplete(user) };
}

export async function transferStudent(user: SessionUser, studentId: string, toSchoolId: string): Promise<void> {
  const prisma = await db();
  const student = await studentFor(user, studentId, { managing: true });
  const target = toSchoolId ? await prisma.school.findUnique({ where: { id: toSchoolId }, select: { id: true, name: true } }) : null;
  if (!target) throw new UserError("Escolha a escola nova.");
  if (target.id === student.schoolId) throw new UserError("O estudante já está nesta escola.");
  const detail = `De ${student.school.name} para ${target.name}`;
  await prisma.student.update({
    where: { id: studentId },
    data: {
      schoolId: target.id,
      // Turma e turno são da escola nova; a referência do Censo era da antiga.
      className: TO_FILL, shift: TO_FILL, census: null, status: "ativo",
      enrollment: { create: eventData(user, "transferencia", student.schoolId, { toSchoolId: target.id, detail }) },
      timeline: { create: { type: "transferencia", title: "Mudança de escola", description: `${detail}. O histórico foi junto.` } },
      accessLogs: { create: auditEntry(user, AUDIT_ACTION.changed, `Escola: ${detail}`) },
    },
  });
  await notifySchool(studentId, "estudante_recebido", `/estudantes/${studentId}/cadastro`);
  invalidateStudent(studentId);
}

export async function closeEnrollment(user: SessionUser, studentId: string, input: { reason: string; note: string; date: string }): Promise<void> {
  const prisma = await db();
  const student = await studentFor(user, studentId, { managing: true });
  if (student.status !== "ativo") throw new UserError("O acompanhamento já está encerrado.");
  const reason = exitReason(input.reason);
  if (!reason) throw new UserError("Escolha o motivo da saída.");
  const date = dayFromInput(input.date || brDay());
  if (!date || brDay(date) > brDay()) throw new UserError("Informe o dia da saída, até hoje.");
  const note = input.note.trim().slice(0, 400) || null;
  await prisma.student.update({
    where: { id: studentId },
    data: {
      status: reason.status,
      enrollment: { create: eventData(user, "saida", student.schoolId, { reason: reason.value, detail: note, date }) },
      timeline: { create: { type: "transferencia", date, title: "Acompanhamento encerrado", description: [reason.label, note].filter(Boolean).join(". ") } },
      accessLogs: { create: auditEntry(user, AUDIT_ACTION.closed, "Acompanhamento na escola") },
    },
  });
  invalidateStudent(studentId);
}

export async function reopenEnrollment(user: SessionUser, studentId: string): Promise<void> {
  const prisma = await db();
  const student = await studentFor(user, studentId, { managing: true });
  if (student.status === "ativo") return;
  await prisma.student.update({
    where: { id: studentId },
    data: {
      status: "ativo",
      enrollment: { create: eventData(user, "retorno", student.schoolId) },
      timeline: { create: { type: "transferencia", title: "Acompanhamento retomado", description: `${student.school.name}. O histórico continua de onde parou.` } },
      accessLogs: { create: auditEntry(user, AUDIT_ACTION.changed, "Acompanhamento na escola retomado") },
    },
  });
  invalidateStudent(studentId);
}

/** A última saída, para o aviso na ficha do estudante encerrado. */
export async function lastExit(studentId: string) {
  const prisma = await db();
  const event = await prisma.enrollmentEvent.findFirst({ where: { studentId, kind: "saida" }, orderBy: { createdAt: "desc" } });
  return event ? { ...event, label: exitReason(event.reason)?.label ?? EXIT_REASONS.at(-1)!.label } : null;
}

/** Quem está na turma, na escola de quem pede: a virada do ano trabalha por turma. */
export async function classForYearTurn(user: SessionUser, key: { schoolId: string; className: string }) {
  const prisma = await db();
  const students = await prisma.student.findMany({
    where: { ...key, status: "ativo" },
    select: { id: true, name: true, gradeYear: true, className: true, shift: true, schoolId: true, avatarHue: true },
    orderBy: { name: "asc" },
  });
  return students.filter((student) => canManageEnrollment(user, student));
}

export type YearTurnRow = { studentId: string; choice: YearTurnChoice; from: string };

/** `from` é o ano que a pessoa viu na tela: se o estudante já mudou (envio repetido, outra pessoa), a linha é pulada. */
export async function turnYear(user: SessionUser, key: { schoolId: string; className: string }, target: { className: string; shift: string }, rows: YearTurnRow[]): Promise<YearTurnCounts> {
  const prisma = await db();
  const students = new Map((await classForYearTurn(user, key)).map((student) => [student.id, student]));
  const className = target.className.trim().slice(0, 40);
  const shift = target.shift.trim().slice(0, 40);
  if (rows.some((row) => row.choice === "avanca") && (!className || !shift)) throw new UserError("Escolha a turma e o turno do ano novo.");
  const counts: YearTurnCounts = { moved: 0, stayed: 0, closed: 0, skipped: 0 };
  const movedTo = new Set<string>();
  for (const row of rows) {
    if (row.choice === "depois") continue;
    const student = students.get(row.studentId);
    if (!student || student.gradeYear !== row.from) { counts.skipped += 1; continue; }
    if (row.choice === "continua") { counts.stayed += 1; continue; }
    if (row.choice === "concluiu") {
      await closeEnrollment(user, student.id, { reason: "concluiu", note: "", date: "" });
      counts.closed += 1;
      continue;
    }
    const next = nextGrade(student.gradeYear);
    if (!next) { counts.skipped += 1; continue; }
    const detail = `${student.gradeYear}, ${student.className} → ${next.gradeYear}, ${className}`;
    const done = await prisma.student.updateMany({
      where: { id: student.id, gradeYear: row.from, className: key.className, schoolId: key.schoolId, status: "ativo" },
      data: { gradeYear: next.gradeYear, stage: next.stage, className, shift },
    });
    if (!done.count) { counts.skipped += 1; continue; }
    await prisma.student.update({
      where: { id: student.id },
      data: {
        enrollment: { create: eventData(user, "ano", student.schoolId, { detail }) },
        timeline: { create: { type: "transferencia", title: "Novo ano letivo", description: detail } },
        accessLogs: { create: auditEntry(user, AUDIT_ACTION.edited, "Cadastro: ano letivo, turma, turno") },
      },
    });
    movedTo.add(next.gradeYear);
    invalidateStudent(student.id);
    counts.moved += 1;
  }
  // A turma cadastrada acompanha quem avançou: a nova é criada; a mesma muda de ano quando ninguém ficou nela.
  if (counts.moved) {
    const gradeYear = movedTo.size === 1 ? [...movedTo][0] : null;
    const where = { schoolId_name: { schoolId: key.schoolId, name: className } };
    const known = await prisma.schoolClass.findUnique({ where });
    const left = await prisma.student.count({ where: { ...key, status: "ativo", ...(gradeYear ? { NOT: { gradeYear } } : {}) } });
    if (!known) await prisma.schoolClass.create({ data: { schoolId: key.schoolId, name: className, gradeYear, shift } });
    else if (className === key.className && gradeYear && !left) await prisma.schoolClass.update({ where, data: { gradeYear, shift } });
  }
  return counts;
}
