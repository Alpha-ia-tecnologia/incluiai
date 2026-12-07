import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { networkName } from "@/lib/network";
import { requireFamilyPortal } from "@/lib/page-context";
import { isFamilyOf } from "@/lib/policy";
import { loadDataCopy, openCopyUntil } from "@/lib/privacy";
import { BackLink } from "@/components/back-link";
import { DataCopy } from "@/components/data-copy";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Cópia dos dados" };

export default async function FamilyDataCopyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, student } = await requireFamilyPortal(id, "Cópia dos dados (portal da família)");
  if (!isFamilyOf(user, id) || !(await openCopyUntil(id))) redirect(`/familia/${id}/privacidade#pedidos`);
  const [sections, network] = await Promise.all([loadDataCopy(id), networkName()]);
  return (
    <div className="max-w-3xl">
      <div className="print:hidden">
        <BackLink href={`/familia/${id}/privacidade#pedidos`}>Privacidade e acessos</BackLink>
        <PageHeader title="Cópia dos dados" actions={<PrintButton label="Imprimir ou salvar em PDF" />} />
      </div>
      <DataCopy sections={sections} name={student.name} network={network} />
    </div>
  );
}
