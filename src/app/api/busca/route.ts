import { db } from "@/lib/prisma";
import { assistantRoute } from "@/lib/assistant/route";
import { studentScopeWhere } from "@/lib/policy";
import { can } from "@/lib/roles";
import { lessonLogHref } from "@/lib/lesson-log";

const LIMIT = 6;
const normalized = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();

export type QuickSearchStudent = {
  id: string;
  name: string;
  detail: string;
  href: string;
  lessonHref: string | null;
  planHref: string;
  dossierHref: string | null;
};

// Busca rápida (Ctrl+K): estudantes pelo nome, só para quem vê nomes na rotina
// pedagógica e só dentro do alcance de cada perfil (escola, vínculo ou rede).
export async function GET(request: Request) {
  return assistantRoute(async (user) => {
    const query = normalized(new URL(request.url).searchParams.get("q") ?? "");
    if (query.length < 2 || !can(user.role, "pedagogical") || !can(user.role, "seeNames")) return Response.json({ students: [] });
    const prisma = await db();
    const all = await prisma.student.findMany({
      where: studentScopeWhere(user),
      select: { id: true, name: true, gradeYear: true, className: true },
      orderBy: { name: "asc" },
    });
    const words = query.split(/\s+/);
    const students: QuickSearchStudent[] = all
      .filter((student) => { const name = normalized(student.name); return words.every((word) => name.includes(word)); })
      .sort((a, b) => Number(!normalized(a.name).startsWith(query)) - Number(!normalized(b.name).startsWith(query)))
      .slice(0, LIMIT)
      .map((student) => ({
        id: student.id,
        name: student.name,
        detail: [student.gradeYear, student.className].filter(Boolean).join(" · "),
        href: `/estudantes/${student.id}`,
        lessonHref: can(user.role, "editRecord") ? lessonLogHref(student.id) : null,
        planHref: `/estudantes/${student.id}/ppi`,
        dossierHref: can(user.role, "dossier") ? `/estudantes/${student.id}/dossie/imprimir` : null,
      }));
    return Response.json({ students });
  });
}
