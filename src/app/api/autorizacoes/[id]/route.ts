import { db } from "@/lib/prisma";
import { canManageEnrollment, isFamilyOf } from "@/lib/policy";
import { serveStudentFile } from "@/lib/student-files";

// O termo assinado: só quem registra (coordenação e gestão da escola) e a própria família.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return serveStudentFile(async (user) => {
    const prisma = await db();
    const term = await prisma.paperConsent.findUnique({
      where: { id },
      select: { studentId: true, fileName: true, mimeType: true, data: true, student: { select: { schoolId: true } } },
    });
    if (!term) return null;
    const family = isFamilyOf(user, term.studentId);
    if (!family && !canManageEnrollment(user, { id: term.studentId, schoolId: term.student.schoolId })) return null;
    return { studentId: term.studentId, data: term.data, mimeType: term.mimeType, fileName: term.fileName, ...(family ? {} : { viewedAs: "Termo de autorização" }) };
  });
}
