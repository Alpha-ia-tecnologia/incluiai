import { getCurrentUser } from "@/lib/auth";
import { PERIODS, parsePeriod } from "@/lib/dashboard";
import { savedDashboard } from "@/lib/dashboard-cache";
import { brDay, formatDateNumeric, formatDateTime } from "@/lib/dates";
import { PANEL_VIEWS, SCORE_CELLS, parseView } from "@/lib/panel-overview";
import { panelTables, whereTable } from "@/lib/panel-tables";
import { csvText } from "@/lib/csv";
import { panelSheet } from "@/lib/panel-sheet";
import { RECORD_GAP_DAYS } from "@/lib/student-alerts";
import { can } from "@/lib/roles";
import { unavailableResponse } from "@/lib/tenant";

const download = (sheet: string, name: string, now: Date) => new Response(sheet, {
  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="painel-${name}-${brDay(now)}.csv"`, "Cache-Control": "no-store" },
});

// Exportar → Planilha, no recorte que está na tela (escola, período e vista).
export async function GET(request: Request) {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  const user = await getCurrentUser();
  if (!user) return new Response("Entre na plataforma para baixar a planilha.", { status: 401 });
  if (!can(user.role, "pedagogical")) return new Response("Seu perfil não tem acesso ao Painel.", { status: 403 });
  const params = new URL(request.url).searchParams;
  const data = await savedDashboard(user, { period: parsePeriod(params.get("periodo")), school: params.get("escola") ?? undefined });
  const view = parseView(params.get("vista"), { network: data.scope.network, management: can(user.role, "management") });
  const bySchool = data.scope.network && !data.scope.schoolId;
  if (view !== "geral") {
    const tables = panelTables(view, data, { exact: can(user.role, "seeNames"), bySchool });
    const label = PANEL_VIEWS.find((item) => item.key === view)!.label;
    return download(csvText([[`Painel de indicadores: ${label}`, data.scope.schoolName ?? "Toda a rede"], ["Período", PERIODS[data.scope.period]], ["Atualizado em", formatDateTime(data.scope.now)], ...tables.flatMap((table) => [[], [table.title], table.columns, ...table.rows])]), view, data.scope.now);
  }
  const { scope, overview, attention, questions, score } = data;
  const before = score.before;
  const sheet = panelSheet({
    scope: scope.schoolName ?? "Toda a rede",
    updated: formatDateTime(scope.now),
    students: overview.students,
    censusBacked: questions.coverage.censusBacked,
    coverage: questions.coverage.steps.map((step) => ({ label: step.key === "registro" ? `${step.label} (últimos ${RECORD_GAP_DAYS} dias)` : step.label, done: step.done })),
    score: before && score.since ? {
      since: formatDateNumeric(score.since),
      rows: SCORE_CELLS.map((cell) => ({ label: cell.label, now: score.now[cell.key], before: before[cell.key] })),
    } : null,
    alerts: attention.byKind.map((kind) => ({ label: kind.label, value: kind.value })),
    schools: scope.network ? questions.schools.map((school) => ({ name: school.name, students: school.students, withAlerts: school.withAlerts, withoutReference: school.withoutReference })) : [],
  });
  const where = whereTable(questions.where, bySchool ? "escola" : "turma");
  return download(where.rows.length ? `${sheet}${csvText([[], [where.title], where.columns, ...where.rows]).slice(1)}` : sheet, "indicadores", scope.now);
}
