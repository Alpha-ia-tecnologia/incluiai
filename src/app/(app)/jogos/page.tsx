import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { studentScopeWhere } from "@/lib/policy";
import { can } from "@/lib/roles";
import { firstName, readList } from "@/lib/format";
import { suggestedLevel, themeFromInterests } from "@/lib/games/themes";
import { GamesHub, type HubStudent } from "@/components/games/games-hub";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Jogos educativos" };

export default async function GamesPage({ searchParams }: { searchParams: Promise<{ estudante?: string }> }) {
  const prisma = await db();
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "editRecord")) redirect("/");
  const { estudante } = await searchParams;
  const students: HubStudent[] = (await prisma.student.findMany({
    where: { status: "ativo", ...studentScopeWhere(user) },
    select: { id: true, name: true, gradeYear: true, className: true, profile: { select: { interests: true, readingSupport: true, mathSupport: true, organization: true } } },
    orderBy: { name: "asc" },
  }))
    .map((student) => ({
      id: student.id,
      name: student.name,
      firstName: firstName(student.name),
      detail: `${student.gradeYear} · ${student.className}`,
      level: suggestedLevel(student.profile),
      theme: themeFromInterests(readList(student.profile?.interests ?? null)),
    }));

  return <GamesHub students={students} initialStudentId={estudante ?? null} />;
}
