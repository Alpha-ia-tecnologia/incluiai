import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { PrintButton } from "@/components/print-button";
import { MaterialView } from "@/components/materials/material-view";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Impressão do material" };

export default async function PrintMaterialPage({ params }: { params: Promise<{ id: string; materialId: string }> }) {
  const prisma = await db();
  const { id, materialId } = await params;
  await requireStudentPage(id, "Impressão de material");
  const material = await prisma.material.findFirst({
    where: { id: materialId, studentId: id },
    include: { images: { select: { cardIndex: true, altText: true, createdAt: true } } },
  });
  if (!material) notFound();
  const objective = material.objectiveId
    ? await prisma.objective.findFirst({ where: { id: material.objectiveId, plan: { studentId: id } }, select: { description: true } })
    : null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/estudantes/${id}/materiais/${material.id}`} className="">Material</BackLink>
        <PrintButton label="Imprimir este material" />
      </div>
      <MaterialView studentId={id} material={material} objective={objective?.description ?? null} imagesOn={false} printMode />
    </>
  );
}
