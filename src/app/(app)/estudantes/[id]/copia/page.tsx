import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { networkName } from "@/lib/network";
import { requireStudentPage } from "@/lib/page-context";
import { canManageEnrollment } from "@/lib/policy";
import { loadDataCopy } from "@/lib/privacy";
import { BackLink } from "@/components/back-link";
import { DataCopy } from "@/components/data-copy";
import { PrintButton } from "@/components/print-button";

export const metadata: Metadata = { title: "Cópia dos dados" };

/** A escola confere a cópia antes de liberar no portal, ou imprime para entregar. */
export default async function StudentDataCopyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, student } = await requireStudentPage(id, "Cópia dos dados", { need: "edit", otherwise: `/estudantes/${id}` });
  if (!canManageEnrollment(user, student)) redirect(`/estudantes/${id}`);
  const [sections, network] = await Promise.all([loadDataCopy(id), networkName()]);
  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href="/privacidade" className="">Central de privacidade</BackLink>
        <PrintButton label="Imprimir ou salvar em PDF" />
      </div>
      <DataCopy sections={sections} name={student.name} network={network} />
    </div>
  );
}
