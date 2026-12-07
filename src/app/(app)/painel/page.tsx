import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { recordJourneyMark } from "@/lib/user-journey";
import { getCurrentUser } from "@/lib/auth";
import { PERIODS, parsePeriod, type DashboardPeriod } from "@/lib/dashboard";
import { savedDashboard } from "@/lib/dashboard-cache";
import { refreshPanel } from "@/actions/panel";
import { can } from "@/lib/roles";
import { plural } from "@/lib/format";
import { formatDate, formatDateTime } from "@/lib/dates";
import { duaIndicators } from "@/lib/dua/indicators";
import { LEGACY_ANCHORS, panelViews, parseView, type PanelView } from "@/lib/panel-overview";
import { EmptyState, PageHeader, Segmented } from "@/components/ui";
import { buttonCls, inputBoxCls, menuItemCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { PrintButton } from "@/components/print-button";
import { MoreMenu } from "@/components/more-menu";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { ACTION_ICONS, AREA_ICONS, PART_ICONS } from "@/components/icons";
import { DoorOpen, HandHelping, RefreshCw, type LucideIcon } from "lucide-react";
import { ScoreStrip } from "./score";
import { LegacyAnchor } from "./legacy-anchor";
import { Overview } from "./overview";
import { WhereToAct } from "./where-to-act";
import { AccessView, DemandsView } from "./network-views";
import { ActivitiesView, FamilyView, LessonsView, ObjectivesView, ProfileView, TeamView } from "./views";
import { redirectToLogin } from "@/lib/login-redirect";

const PERIOD_SHORT: Record<DashboardPeriod, string> = { "30d": "30 dias", "90d": "90 dias", ano: "Este ano", tudo: "Todo o histórico" };
const VIEW_ICONS: Record<PanelView, LucideIcon> = {
  geral: PART_ICONS.resumo,
  objetivos: PART_ICONS.plano,
  aulas: PART_ICONS.registro,
  atividades: PART_ICONS.atividade,
  perfil: PART_ICONS.comoAprende,
  familia: AREA_ICONS.familia,
  demandas: HandHelping,
  acesso: DoorOpen,
  equipe: AREA_ICONS.pessoas,
};

const SAVED_AFTER_MS = 30_000;

export const metadata: Metadata = { title: "Painel" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ periodo?: string; escola?: string; vista?: string }> }) {
  const filters = await searchParams;
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "pedagogical")) redirect("/");
  await recordJourneyMark(user.id, "painel");

  const period = parsePeriod(filters.periodo);
  const data = await savedDashboard(user, { period, school: filters.escola });
  const { scope, overview: o } = data;
  const viewer = { network: scope.network, management: can(user.role, "management") };
  const views = panelViews(viewer);
  const view = parseView(filters.vista, viewer);
  const dua = view === "atividades" ? await duaIndicators(user, { start: scope.start, now: scope.now, schoolId: scope.schoolId, schoolName: scope.schoolName }) : null;
  const periodText = PERIODS[period].toLowerCase();

  const href = (changes: { periodo?: DashboardPeriod; vista?: PanelView }) => {
    const params = new URLSearchParams();
    const periodo = changes.periodo ?? period;
    const vista = changes.vista ?? view;
    if (vista !== "geral") params.set("vista", vista);
    if (periodo !== "ano") params.set("periodo", periodo);
    if (scope.network && scope.schoolId) params.set("escola", scope.schoolId);
    const query = params.toString();
    return query ? `/painel?${query}` : "/painel";
  };

  // Números guardados há pouco (rede grande): quem quiser refaz a conta na hora.
  const saved = new Date().getTime() - scope.now.getTime() > SAVED_AFTER_MS;
  const byStudentSchool = scope.network && !scope.schoolId;
  // Na rede, a linha abre o Painel da escola; na escola, a lista da turma. A Secretaria não abre lista com nomes.
  const whereHref = byStudentSchool ? (row: { key: string }) => `/painel?${new URLSearchParams({ escola: row.key, ...(period === "ano" ? {} : { periodo: period }) })}`
    : can(user.role, "seeNames") ? (row: { key: string }) => `/estudantes?${new URLSearchParams({ turma: row.key })}` : null;
  const exportParams = { periodo: period, ...(scope.network && scope.schoolId ? { escola: scope.schoolId } : {}) };
  const sheetHref = `/painel/planilha?${new URLSearchParams({ ...exportParams, ...(view === "geral" ? {} : { vista: view }) })}`;
  const lede = (
    <>
      <span className="font-medium text-ink">{scope.schoolName ?? "Toda a rede"}</span>
      {o.students ? <> · <span data-testid="total-estudantes">{plural(o.students, "estudante", "estudantes")}</span> · {plural(o.schools, "escola", "escolas")} · {plural(o.classes, "turma", "turmas")}</> : null}
      {o.students ? <span className="hidden print:inline"> · {PERIODS[period]}{scope.start ? ` (desde ${formatDate(scope.start)})` : ""}</span> : null}
      {" "}· atualizado em {formatDateTime(scope.now)}
    </>
  );
  const exportMenu = o.students ? (
    <MoreMenu text="Exportar" icon="exportar" label="Exportar o painel">
      <PrintButton label="Imprimir" className={menuItemCls} />
      <PrintButton label="Salvar em PDF" pdf className={menuItemCls} />
      <a href={sheetHref} download className={menuItemCls}><ACTION_ICONS.exportarPlanilha size={16} aria-hidden /> Planilha (CSV)</a>
      {can(user.role, "management") ? <Link href={`/painel/relatorio?${new URLSearchParams(exportParams)}`} className={menuItemCls}><PART_ICONS.relatorios size={16} aria-hidden /> {scope.network ? "Relatório da rede" : "Relatório da escola"}</Link> : null}
    </MoreMenu>
  ) : null;

  return (
    <>
      <PageHeader
        title="Painel de indicadores"
        lede={lede}
        actions={saved ? (
          <form action={refreshPanel} className="print:hidden">
            <PendingButton className={buttonCls("quiet", "sm")} pendingText="Refazendo as contas…"><RefreshCw size={16} aria-hidden /> Atualizar os números</PendingButton>
          </form>
        ) : undefined}
      />

      {/* Uma barra só, igual em todas as abas: escola (na rede), período e, no fim, Exportar o que está na tela. */}
      {o.students || scope.network ? (
        <div data-recorte className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
          {scope.network ? (
            <AutoFilterForm label="Recorte do painel" className="w-full sm:w-auto">
              {view !== "geral" ? <input type="hidden" name="vista" value={view} /> : null}
              {period !== "ano" ? <input type="hidden" name="periodo" value={period} /> : null}
              <label htmlFor="escola" className="sr-only">Escola</label>
              {/* w-full: sem ele, o nome de escola mais longo vira a largura mínima e a página rola de lado a 320 px. */}
              <span className="relative block w-full sm:w-72">
                <AREA_ICONS.escolas size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
                <select id="escola" name="escola" defaultValue={scope.schoolId ?? ""} className={`${inputBoxCls} w-full pl-10`}>
                  <option value="">Toda a rede</option>
                  {scope.schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
                </select>
              </span>
              <button type="submit" className="sr-only">Ver</button>
            </AutoFilterForm>
          ) : null}
          {o.students ? (
            <Segmented
              label="Período"
              items={(Object.keys(PERIODS) as DashboardPeriod[]).map((key) => ({ key, href: href({ periodo: key }), label: PERIOD_SHORT[key], current: key === period }))}
            />
          ) : null}
          {exportMenu ? <div className="ml-auto">{exportMenu}</div> : null}
        </div>
      ) : null}

      {o.students ? (
        <nav aria-label="Vistas do painel" className="page-tabs mb-5 print:hidden">
          <ul>
            {views.map((item) => {
              const Icon = VIEW_ICONS[item.key];
              return (
                <li key={item.key}>
                  <Link href={href({ vista: item.key })} aria-current={item.key === view ? "page" : undefined} className="page-tab">
                    <Icon size={16} aria-hidden className="shrink-0" />{item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      {o.students === 0 ? (
        <EmptyState icon={AREA_ICONS.painel} title="Ainda não há estudantes ativos neste recorte" hint="Quando houver estudantes cadastrados, os indicadores aparecem aqui." action={can(user.role, "management") ? <Link href="/cadastros/implantacao" className="task-action">Ver a implantação</Link> : <Link href="/estudantes/novo" className="task-action">Cadastrar estudante</Link>} />
      ) : view === "geral" ? (
        <>
          <LegacyAnchor anchors={LEGACY_ANCHORS} />
          <ScoreStrip data={data} />
          <WhereToAct rows={data.questions.where} by={byStudentSchool ? "escola" : "turma"} hrefOf={whereHref} />
          <Overview data={data} nominal={can(user.role, "seeNames")} canCensus={can(user.role, "importCensus") || can(user.role, "configureCensus")} periodText={periodText} />
        </>
      ) : view === "objetivos" ? <ObjectivesView data={data} periodText={periodText} />
        : view === "aulas" ? <LessonsView data={data} periodText={periodText} />
          : view === "atividades" ? <ActivitiesView data={data} dua={dua} periodText={periodText} canConfigureAi={can(user.role, "configureAi")} canPlanDua={can(user.role, "planDua")} />
            : view === "perfil" ? <ProfileView data={data} periodText={periodText} />
              : view === "familia" ? <FamilyView data={data} consentBoard={can(user.role, "editRecord")} />
                : view === "demandas" ? <DemandsView data={data} nominal={can(user.role, "seeNames")} />
                  : view === "acesso" ? <AccessView data={data} nominal={can(user.role, "seeNames")} periodText={periodText} />
                    : <TeamView data={data} periodText={periodText} />}
    </>
  );
}
