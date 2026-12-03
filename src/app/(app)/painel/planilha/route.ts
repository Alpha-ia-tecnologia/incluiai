import { getCurrentUser } from "@/lib/auth";
import { loadDashboard, parsePeriod } from "@/lib/dashboard";
import { brDay, formatDateTime } from "@/lib/dates";
import { panelSheet } from "@/lib/panel-sheet";
import { RECORD_GAP_DAYS } from "@/lib/student-alerts";
import { can } from "@/lib/roles";
import { unavailableResponse } from "@/lib/tenant";

// Exportar → Planilha, no recorte que está na tela (escola e período).
export async function GET(request: Request) {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  const user = await getCurrentUser();
  if (!user) return new Response("Entre na plataforma para baixar a planilha.", { status: 401 });
  if (!can(user.role, "pedagogical")) return new Response("Seu perfil não tem acesso ao Painel.", { status: 403 });
  const params = new URL(request.url).searchParams;
  const data = await loadDashboard(user, { period: parsePeriod(params.get("periodo")), school: params.get("escola") ?? undefined });
  const { scope, overview, attention, questions } = data;
  const sheet = panelSheet({
    scope: scope.schoolName ?? "Toda a rede",
    updated: formatDateTime(scope.now),
    students: overview.students,
    censusBacked: questions.coverage.censusBacked,
    coverage: questions.coverage.steps.map((step) => ({ label: step.key === "registro" ? `${step.label} (últimos ${RECORD_GAP_DAYS} dias)` : step.label, done: step.done })),
    recordsBefore: questions.coverage.recordsBefore,
    alerts: attention.byKind.map((kind) => ({ label: kind.label, value: kind.value })),
    schools: scope.network ? questions.schools.map((school) => ({ name: school.name, students: school.students, withAlerts: school.withAlerts, withoutReference: school.withoutReference })) : [],
  });
  return new Response(sheet, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="painel-indicadores-${brDay(scope.now)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
