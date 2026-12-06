import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, RefreshCw, Trash2 } from "lucide-react";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { refreshReportData, removeReportDraft, saveReport } from "@/actions/reports";
import { reportData } from "@/lib/reports";
import { Card } from "@/components/ui";
import { ReportView } from "@/components/reports/report-view";
import { OpinionEditor } from "@/components/reports/report-forms";
import { BUTTON_CLS } from "@/components/form-styles";
import { ActionForm } from "@/components/action-form";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Relatório do período" };

export default async function ReportPage({ params }: { params: Promise<{ id: string; reportId: string }> }) {
  const prisma = await db();
  const { id, reportId } = await params;
  const { can } = await requireStudentPage(id, "Relatório do período");
  const team = can.edit;
  const report = await prisma.studentReport.findFirst({ where: { id: reportId, studentId: id, ...(team ? {} : { status: "validado" }) } });
  if (!report) notFound();
  const data = reportData(report.data);
  const draft = report.status !== "validado";
  const editing = draft && team;

  return (
    <div className="grid min-w-0 max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/estudantes/${id}/relatorios`} className="">Relatórios</BackLink>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <ActionForm action={refreshReportData.bind(null, id, report.id)}>
              <button type="submit" className={BUTTON_CLS.quiet}><RefreshCw size={16} aria-hidden /> Atualizar com os registros</button>
            </ActionForm>
          ) : null}
          <Link href={`/estudantes/${id}/relatorios/${report.id}/imprimir`} className={BUTTON_CLS.quiet}><Printer size={16} aria-hidden /> Imprimir ou salvar em PDF</Link>
        </div>
      </div>
      <Card>
        <ReportView data={data} opinion={report.opinion} status={report.status} validatedByName={report.validatedByName} validatedAt={report.validatedAt} showOpinion={!editing} />
      </Card>
      {editing ? (
        <Card>
          <OpinionEditor action={saveReport.bind(null, id, report.id)} opinion={report.opinion} canValidate={can.validateReports} />
          <details className="mt-6 rounded-2xl bg-surface-muted p-4">
            <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Excluir este rascunho</summary>
            <p className="my-3 text-sm text-ink-soft">O rascunho e o parecer escrito saem. Os registros do período continuam na ficha.</p>
            <ActionForm action={removeReportDraft.bind(null, id, report.id)}>
              <button type="submit" className={BUTTON_CLS.danger}><Trash2 size={16} aria-hidden /> Excluir o rascunho</button>
            </ActionForm>
          </details>
        </Card>
      ) : null}
    </div>
  );
}
