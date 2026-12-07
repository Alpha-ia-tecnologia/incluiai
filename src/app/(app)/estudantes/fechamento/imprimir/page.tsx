import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { plural } from "@/lib/format";
import { redirectToLogin } from "@/lib/login-redirect";
import { findPeriod } from "@/lib/period-close";
import { reportsToPrint } from "@/lib/period-closing";
import { reportData } from "@/lib/reports";
import { can } from "@/lib/roles";
import { closingHref, param, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";
import { PrintButton } from "@/components/print-button";
import { ReportView } from "@/components/reports/report-view";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Impressão dos relatórios" };

export default async function PrintPeriodReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!can(user.role, "editRecord")) redirect("/estudantes");
  const period = findPeriod(param(query.periodo));
  const classKey = param(query.turma);
  const { reports, left } = await reportsToPrint(user, period, classKey);
  return (
    <div className="max-w-3xl">
      <div className="print:hidden">
        <BackLink href={closingHref({ period: period.key, classKey })}>Fechamento do período</BackLink>
        <PageHeader
          title="Relatórios para entregar"
          lede={reports.length ? `${plural(reports.length, "relatório validado", "relatórios validados")}, em palavras da família e com a linha de assinatura.${left ? ` Mais ${left} em outra impressão: escolha uma turma.` : ""}` : undefined}
          actions={reports.length ? <PrintButton label="Imprimir ou salvar em PDF" /> : undefined}
        />
      </div>
      {reports.length ? reports.map((report, index) => (
        <div key={report.id} data-relatorio className={`rounded-2xl border border-line bg-paper-raised p-6 print:rounded-none print:border-0 print:p-0 ${index ? "mt-6 print:mt-0" : ""} print:break-after-page print:last:break-after-auto`}>
          <ReportView prefix={`relatorio-${report.id}`} data={reportData(report.data)} opinion={report.opinion} status={report.status} validatedByName={report.validatedByName} validatedAt={report.validatedAt} audience="familia" />
          <div className="mt-12 grid break-inside-avoid grid-cols-2 gap-8 text-sm text-ink">
            <p className="border-t border-ink pt-1">Assinatura da família</p><p className="border-t border-ink pt-1">Data</p>
          </div>
        </div>
      )) : <EmptyState title="Nenhum relatório validado neste período" hint="Depois de validado, o relatório aparece aqui para imprimir." />}
    </div>
  );
}
