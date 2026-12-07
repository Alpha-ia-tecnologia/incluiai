import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireFamilyPortal } from "@/lib/page-context";
import { markOpenedByFamily, reportData } from "@/lib/reports";
import { isFamilyOf } from "@/lib/policy";
import { PageHeader, Card } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { ReadAloud } from "@/components/read-aloud";
import { ReportView } from "@/components/reports/report-view";
import { firstName } from "@/lib/format";
import { BackLink } from "@/components/back-link";

const REPORT_ID = "relatorio-familia";

export const metadata: Metadata = { title: "Relatório da escola" };

export default async function FamilyReportPage({ params }: { params: Promise<{ id: string; reportId: string }> }) {
  const prisma = await db();
  const { id, reportId } = await params;
  const { student, user } = await requireFamilyPortal(id, "Relatório do período (portal da família)");
  const report = await prisma.studentReport.findFirst({ where: { id: reportId, studentId: id, status: "validado" } });
  if (!report) notFound();
  if (!report.familyOpenedAt && isFamilyOf(user, id)) await markOpenedByFamily(report.id);
  return (
    <>
      <BackLink href={`/familia/${id}`}>{`Acompanhamento de ${firstName(student.name)}`}</BackLink>
      <PageHeader title="Relatório da escola" lede="O que a escola registrou no período e o parecer da equipe sobre o acompanhamento." actions={<div className="flex flex-wrap gap-2"><ReadAloud targetId={REPORT_ID} label="Ouvir o relatório" /><PrintButton label="Imprimir" /></div>} />
      <Card className="max-w-3xl">
        <div id={REPORT_ID}>
          <ReportView data={reportData(report.data)} opinion={report.opinion} status={report.status} validatedByName={report.validatedByName} validatedAt={report.validatedAt} audience="familia" />
        </div>
      </Card>
    </>
  );
}
