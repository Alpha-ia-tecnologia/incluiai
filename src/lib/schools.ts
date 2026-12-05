import "server-only";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { can } from "./roles";
import { canAccessSchool, fixedSchoolId } from "./policy";
import { UserError } from "./user-error";

function requireManagement(user: SessionUser) {
  if (!can(user.role, "management")) throw new UserError("Apenas coordenação, gestão ou Secretaria podem gerir cadastros.", "forbidden");
}

// A coordenação e a gestão cuidam das turmas da própria escola; escola nova é da rede.
function requireSchool(user: SessionUser, schoolId: string) {
  requireManagement(user);
  if (!canAccessSchool(user, schoolId)) throw new UserError("Você cuida só das turmas da sua escola.", "forbidden");
}

export async function createSchool(user: SessionUser, input: { name: string; region: string }) {
  const prisma = await db();
  requireManagement(user);
  if (fixedSchoolId(user)) throw new UserError("Só a Secretaria de Educação cadastra escolas.", "forbidden");
  if (!input.name || !input.region) throw new UserError("Nome e região são obrigatórios.");
  await prisma.school.create({ data: { name: input.name, region: input.region } });
}

export async function saveClass(user: SessionUser, input: { schoolId: string; name: string; gradeYear: string | null; shift: string }) {
  const prisma = await db();
  requireManagement(user);
  if (!input.schoolId || !input.name) throw new UserError("Escola e nome da turma são obrigatórios.");
  requireSchool(user, input.schoolId);
  const details = { gradeYear: input.gradeYear, shift: input.shift || "manha" };
  await prisma.schoolClass.upsert({
    where: { schoolId_name: { schoolId: input.schoolId, name: input.name } },
    create: { schoolId: input.schoolId, name: input.name, ...details },
    update: details,
  });
}

export async function deleteClass(user: SessionUser, classId: string) {
  const prisma = await db();
  requireManagement(user);
  const schoolClass = await prisma.schoolClass.findUnique({ where: { id: classId }, select: { schoolId: true } });
  if (!schoolClass) throw new UserError("Turma não encontrada.", "not_found");
  requireSchool(user, schoolClass.schoolId);
  await prisma.schoolClass.delete({ where: { id: classId } });
}
