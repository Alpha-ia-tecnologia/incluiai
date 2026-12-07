import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireFamilyPortal } from "@/lib/page-context";
import { familyMaterialWhere, isFamilyOf } from "@/lib/policy";
import { markMaterialOpened } from "@/lib/school-family";
import { MaterialView } from "@/components/materials/material-view";
import { PrintButton } from "@/components/print-button";
import { parseJson } from "@/lib/format";
import { withoutCodes, withoutCodesDeep } from "@/lib/without-codes";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Material de apoio para casa" };

export default async function FamilyMaterialPage({ params }: { params: Promise<{ id: string; materialId: string }> }) {
  const prisma = await db();
  const { id, materialId } = await params;
  const { user } = await requireFamilyPortal(id, "Material de apoio (portal da família)");
  const material = await prisma.material.findFirst({
    where: { id: materialId, studentId: id, ...familyMaterialWhere },
    include: { images: { select: { cardIndex: true, altText: true, createdAt: true } } },
  });
  if (!material) notFound();
  if (!material.familyOpenedAt && isFamilyOf(user, id)) await markMaterialOpened(material.id);
  const objective = material.objectiveId
    ? await prisma.objective.findFirst({ where: { id: material.objectiveId, plan: { studentId: id } }, select: { description: true } })
    : null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/familia/${id}#materiais`} className="">Acompanhamento</BackLink>
        <PrintButton label="Imprimir material" />
      </div>
      <h1 className="mb-4 font-display text-3xl font-bold leading-tight tracking-tight text-ink">Material de apoio para casa</h1>
      <MaterialView
        studentId={id}
        material={{ ...material, title: withoutCodes(material.title), content: JSON.stringify(withoutCodesDeep(parseJson<unknown>(material.content, {}))) }}
        objective={objective ? withoutCodes(objective.description) : null}
        imagesOn={false}
        canEdit={false}
        printHref={null}
      />
    </>
  );
}
