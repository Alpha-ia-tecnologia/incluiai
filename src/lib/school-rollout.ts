import "server-only";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { linkedStudentIds, schoolScopeWhere } from "./policy";
import { can, roleScope, rolesWith, teachingContext } from "./roles";
import { rolloutOf, type SchoolRollout } from "./rollout";

/** O roteiro de cada escola que a pessoa acompanha, as mais atrasadas primeiro. */
export async function loadRollout(user: SessionUser): Promise<SchoolRollout[]> {
  const prisma = await db();
  if (!can(user.role, "management")) return [];
  const [schools, users] = await Promise.all([
    prisma.school.findMany({
      where: schoolScopeWhere(user),
      select: {
        id: true, name: true, censusSnapshot: { select: { importedAt: true } }, _count: { select: { classes: true } },
        students: { where: { status: "ativo" }, select: { id: true, consent: { select: { id: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({ where: { deactivatedAt: null }, select: { role: true, schoolId: true, studentId: true, studentLinks: { select: { studentId: true } } } }),
  ]);
  const managers: string[] = rolesWith("management").filter((role) => roleScope(role) === "escola");
  const withFamily = new Set(users.filter((account) => can(account.role, "familyPortal")).flatMap(linkedStudentIds));
  const viewer = can(user.role, "editRecord") ? "escola" : "rede";
  return schools
    .map((school) => {
      const staff = users.filter((account) => account.schoolId === school.id);
      const teaching = (context: "sala_comum" | "aee") => staff.filter((account) => teachingContext(account.role as Parameters<typeof teachingContext>[0]) === context).length;
      return rolloutOf({
        id: school.id, name: school.name,
        managers: staff.filter((account) => managers.includes(account.role)).length,
        teachers: teaching("sala_comum"), aeeTeachers: teaching("aee"),
        classes: school._count.classes,
        censusAt: school.censusSnapshot?.importedAt ?? null,
        students: school.students.length,
        families: school.students.filter((student) => withFamily.has(student.id)).length,
        decided: school.students.filter((student) => student.consent).length,
      }, viewer);
    })
    .sort((a, b) => a.done - b.done || a.name.localeCompare(b.name, "pt-BR"));
}
