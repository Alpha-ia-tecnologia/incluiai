import type { Metadata } from "next";
import { studentAI } from "@/lib/agents/capabilities";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { MaterialView } from "@/components/materials/material-view";
import { CreatedNotice } from "@/components/created-notice";
import { readMaterialCreated, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Material de apoio" };

export default async function MaterialPage({ params, searchParams }: { params: Promise<{ id: string; materialId: string }>; searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const [{ id, materialId }, query] = await Promise.all([params, searchParams]);
  const { can } = await requireStudentPage(id, "Material de apoio");
  const material = await prisma.material.findFirst({
    where: { id: materialId, studentId: id },
    include: { images: { select: { cardIndex: true, altText: true, createdAt: true } } },
  });
  if (!material) notFound();
  const team = can.edit;
  const imagesOn = (await studentAI(id)).images;
  const objective = material.objectiveId
    ? await prisma.objective.findFirst({ where: { id: material.objectiveId, plan: { studentId: id } }, select: { description: true } })
    : null;

  const created = readMaterialCreated(query);
  const notice = created
    ? [
        `Material criado ${created.source === "ia" ? "pelos agentes de IA" : "pelas regras da plataforma"}.`,
        material.status === "aprovado" ? "" : "Revise e aprove antes de usar.",
        created.images !== null ? `${created.images} ${created.images === 1 ? "imagem pronta" : "imagens prontas"}.` : "",
        created.failed ? (team && imagesOn ? "Algumas imagens não saíram agora: toque em Desenhar para tentar de novo." : "Algumas imagens não saíram agora.") : "",
      ].filter(Boolean).join(" ")
    : null;

  return (
    <>
      <BackLink href={`/estudantes/${id}/materiais#material-${material.id}`}>Materiais de apoio</BackLink>
      {notice ? <CreatedNotice>{notice}</CreatedNotice> : null}
      <MaterialView studentId={id} material={material} objective={objective?.description ?? null} imagesOn={imagesOn} canEdit={team} />
    </>
  );
}
