import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { studentScopeWhere } from "./policy";
import { can, isLinkedRole } from "./roles";
import { UserError, type Problem } from "./user-error";
import { LESSON_PROBLEM, asksAttendance, lessonDate, missingAnswers } from "./lesson-log";
import { saveDiaryEntry } from "./records";
import { firstName } from "./format";
import { classSheetCounts, classSheetProblems, parseClassKey, readClassRows } from "./class-lessons";

/** Os estudantes ativos da turma que a pessoa acompanha, em ordem de nome. */
export async function classStudents(user: SessionUser, key: string) {
  const parsed = parseClassKey(key);
  if (!parsed || !can(user.role, "editRecord")) return [];
  const prisma = await db();
  return prisma.student.findMany({
    where: { AND: [studentScopeWhere(user), { schoolId: parsed.schoolId, className: parsed.className, status: "ativo" }] },
    select: { id: true, name: true, avatarHue: true, school: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
}

/**
 * A aula da turma de uma vez: confere todas as linhas antes de gravar (nada se salva pela metade),
 * depois registra cada aula como o registro individual. Faltou: no AEE, a falta com o motivo; na sala comum, nada.
 */
export async function saveClassLessons(user: SessionUser, key: string, input: { read: (name: string) => string | null; lessonDay: string; authorRole: string }) {
  const students = await classStudents(user, key);
  if (!students.length) throw new UserError("Turma não encontrada entre os estudantes que você acompanha.", "not_found");
  const authorRole = input.authorRole.trim().slice(0, 60);
  const attendance = asksAttendance(user.role, authorRole);
  const rows = readClassRows(students.map((student) => student.id), input.read);
  const names = new Map(students.map((student) => [student.id, firstName(student.name)]));
  const problems: Problem[] = [
    ...(lessonDate(input.lessonDay) ? [] : [{ field: "lessonDay", message: LESSON_PROBLEM.lessonDay }]),
    ...(authorRole && !isLinkedRole(authorRole) ? [] : [{ field: "authorRole", message: LESSON_PROBLEM.authorRole }]),
    ...classSheetProblems(rows, (id) => names.get(id) ?? "", { attendance }),
  ];
  if (problems.length) throw new UserError(missingAnswers(problems.length), "invalid", problems);

  for (const row of rows) {
    if (row.absent && !attendance) continue;
    await saveDiaryEntry(user, row.studentId, row.absent
      ? { participation: "", supportLevel: Number.NaN, criterionMet: "", authorRole, lessonDay: input.lessonDay, attendance: "falta", reason: row.reason }
      : {
          objectiveId: row.objectiveId || null,
          participation: row.participation,
          supportLevel: row.supportLevel,
          criterionMet: row.criterionMet,
          authorRole,
          lessonDay: input.lessonDay,
          attendance: attendance ? "realizado" : null,
        });
  }
  return { ...classSheetCounts(rows), attendance };
}
