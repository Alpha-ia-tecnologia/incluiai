import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./prisma";

// O que a lista mostra de cada objetivo (degraus pequenos, tendência, queda de participação) olha até 8 aulas.
const LESSONS_PER_OBJECTIVE = 8;

export type RecentLesson = { id: string; studentId: string; objectiveId: string | null; date: Date; supportLevel: number; participation: string; /** Quantas aulas o objetivo tem ao todo. */ total: number };

/**
 * As últimas aulas de cada objetivo, por estudante: o banco escolhe as mais recentes, em vez de
 * mandar todos os registros desde sempre. Da mais antiga à mais nova.
 */
export async function recentLessons(studentIds: string[]): Promise<Map<string, RecentLesson[]>> {
  const byStudent = new Map<string, RecentLesson[]>();
  if (!studentIds.length) return byStudent;
  const prisma = await db();
  const rows = await prisma.$queryRaw<(Omit<RecentLesson, "total"> & { total: bigint | number })[]>`
    SELECT "id", "studentId", "objectiveId", "date", "supportLevel", "participation", "total"
    FROM (
      SELECT "id", "studentId", "objectiveId", "date", "supportLevel", "participation",
        ROW_NUMBER() OVER (PARTITION BY "studentId", "objectiveId" ORDER BY "date" DESC, "id" DESC) AS "position",
        COUNT(*) OVER (PARTITION BY "studentId", "objectiveId") AS "total"
      FROM "DiaryEntry"
      WHERE "studentId" IN (${Prisma.join(studentIds)})
    ) AS "recent"
    WHERE "position" <= ${LESSONS_PER_OBJECTIVE}
    ORDER BY "date" ASC, "id" ASC`;
  for (const row of rows) {
    const lesson = { ...row, date: new Date(row.date), supportLevel: Number(row.supportLevel), total: Number(row.total) };
    const list = byStudent.get(lesson.studentId);
    if (list) list.push(lesson);
    else byStudent.set(lesson.studentId, [lesson]);
  }
  return byStudent;
}
