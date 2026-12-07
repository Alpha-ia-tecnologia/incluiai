import { getCurrentUser } from "@/lib/auth";
import { accessPeriod, accessSince } from "@/lib/privacy-core";
import { csvText } from "@/lib/csv";
import { brDay, formatDateTime } from "@/lib/dates";
import { canSeePrivacyCenter, justifiedAccesses } from "@/lib/privacy";
import { roleLabel } from "@/lib/roles";
import { unavailableResponse } from "@/lib/tenant";

export async function GET(request: Request) {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  const user = await getCurrentUser();
  if (!user) return new Response("Entre na plataforma para baixar a planilha.", { status: 401 });
  if (!canSeePrivacyCenter(user)) return new Response("Seu perfil não tem acesso a este relatório.", { status: 403 });
  const period = accessPeriod(new URL(request.url).searchParams.get("periodo"));
  const rows = await justifiedAccesses(user, accessSince(period, new Date()));
  const named = rows.some((row) => row.student.name);
  const sheet = csvText([
    ["Quando", "Quem", "Perfil", ...(named ? ["Estudante"] : []), "Escola", "Motivo"],
    ...rows.map((row) => [formatDateTime(row.at), row.actor, roleLabel(row.role), ...(named ? [row.student.name ?? ""] : []), row.student.school, row.reason]),
  ]);
  return new Response(sheet, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="acessos-justificados-${brDay()}.csv"`, "Cache-Control": "no-store" } });
}
