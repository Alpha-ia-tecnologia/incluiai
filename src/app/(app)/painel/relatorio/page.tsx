import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { censusOverview } from "@/lib/census";
import { getMonitor } from "@/lib/census-monitor";
import { PERIODS, parsePeriod } from "@/lib/dashboard";
import { savedDashboard } from "@/lib/dashboard-cache";
import { formatDate, formatDateTime } from "@/lib/dates";
import { plural } from "@/lib/format";
import { networkName } from "@/lib/network";
import { accessTables, adoptionTables, censusTables, demandTables, panelTables, scoreTable, whereTable, type PanelTable } from "@/lib/panel-tables";
import { can } from "@/lib/roles";
import { param, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Relatório da rede" };

function ReportTable({ table, section }: { table: PanelTable; section: string }) {
  if (!table.rows.length) return null;
  const wide = table.columns.length > 6;
  const side = (index: number) => (index < (table.texts ?? 1) ? "text-left" : "text-right tabular-nums");
  return (
    <div className="mt-4 break-inside-avoid overflow-x-auto" {...(table.columns.length > 3 ? { tabIndex: 0, role: "region", "aria-label": table.title } : {})}>
      <table className={`w-full border-collapse ${wide ? "min-w-[44rem] text-xs" : "text-sm"}`}>
        <caption className={table.title === section ? "sr-only" : "pb-1.5 text-left text-sm font-medium text-ink"}>{table.title}</caption>
        <thead><tr>{table.columns.map((column, index) => <th key={column} scope="col" className={`border-b border-ink-soft/50 py-1.5 pr-2 align-bottom font-normal text-ink-soft ${side(index)}`}>{column}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((row, position) => (
            <tr key={position}>
              {row.map((value, index) => index ? <td key={index} className={`border-b border-line py-1.5 pr-2 text-ink ${side(index)}`}>{value}</td> : <th key={index} scope="row" className="border-b border-line py-1.5 pr-2 text-left font-normal text-ink">{value}</th>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Relatório do período, para a reunião, o conselho ou a prestação de contas: só números, sem nomes.
export default async function NetworkReportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!can(user.role, "management")) redirect("/painel");
  const period = parsePeriod(param(query.periodo));
  const data = await savedDashboard(user, { period, school: param(query.escola) || undefined });
  const { scope, overview: o, score } = data;
  const bySchool = scope.network && !scope.schoolId;
  const options = { exact: can(user.role, "seeNames"), bySchool };
  // O Censo é da rede inteira (Secretaria) ou da própria escola; com uma escola escolhida na rede, fica de fora.
  const [network, census, monitor] = await Promise.all([networkName(), scope.network && scope.schoolId ? null : censusOverview(user), getMonitor(scope.now)]);
  const fnde = { fnde: scope.network ? monitor.row?.fndeAee ?? null : null, fndeYear: monitor.row?.fndeYear ?? null };
  const sections = [
    { title: "Como está o acompanhamento", tables: [scoreTable(score, o.students), ...(data.questions.where.length > 1 ? [whereTable(data.questions.where, bySchool ? "escola" : "turma")] : [])] },
    { title: "Aprendizagem", tables: panelTables("objetivos", data, options).slice(0, 3) },
    { title: "Demandas", tables: demandTables(data.demands.rows, options) },
    { title: "Acesso e permanência", tables: accessTables(data.permanence, options) },
    { title: "Censo Escolar e Fundeb", tables: census ? censusTables(census, fnde) : [] },
    { title: "Uso da plataforma", tables: adoptionTables(data.team.adoption) },
  ].filter((section) => section.tables.some((table) => table.rows.length));
  const title = bySchool ? "Relatório da rede" : "Relatório da escola";
  const back = new URLSearchParams({ ...(period === "ano" ? {} : { periodo: period }), ...(scope.network && scope.schoolId ? { escola: scope.schoolId } : {}) });

  return (
    <div className="max-w-4xl">
      <div className="print:hidden">
        <BackLink href={back.size ? `/painel?${back}` : "/painel"}>Painel de indicadores</BackLink>
        <PageHeader title={title} lede={`${PERIODS[period]}. Só números, sem nomes.`} actions={<PrintButton label="Imprimir ou salvar em PDF" />} />
      </div>
      <article data-relatorio className="rounded-2xl border border-line bg-paper-raised p-6 print:rounded-none print:border-0 print:p-0">
        <header className="border-b border-line pb-4">
          <p className="text-sm text-ink-soft">{network ?? "Rede municipal de ensino"}</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">{title}: educação especial inclusiva</h2>
          <p className="mt-1 text-sm text-ink">{scope.schoolName ?? "Toda a rede"} · {PERIODS[period]}{scope.start ? ` (${formatDate(scope.start)} a ${formatDate(scope.now)})` : ""}</p>
          <p className="mt-1 text-sm text-ink-soft">{plural(o.students, "estudante", "estudantes")}, {plural(o.schools, "escola", "escolas")} e {plural(o.classes, "turma", "turmas")}. Emitido em {formatDateTime(scope.now)}.</p>
        </header>
        {sections.map((section) => (
          <section key={section.title} className="mt-8">
            <h3 className="break-after-avoid font-display text-lg font-semibold tracking-tight text-ink">{section.title}</h3>
            {section.tables.map((table) => <ReportTable key={table.title} table={table} section={section.title} />)}
          </section>
        ))}
        {options.exact ? null : <p className="mt-6 text-sm text-ink-soft">De 1 a 4 estudantes, o número aparece como &ldquo;menos de 5&rdquo;; o traço protege um número pequeno vizinho ou marca o que não se compara.</p>}
        <div className="mt-16 hidden grid-cols-2 gap-10 break-inside-avoid text-sm text-ink-soft print:grid">
          <p className="border-t border-ink pt-1">Responsável pelo relatório</p><p className="border-t border-ink pt-1">Data</p>
        </div>
      </article>
    </div>
  );
}
