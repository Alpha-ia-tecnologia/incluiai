import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { planningContext } from "@/lib/page-context";
import { taskContent } from "@/lib/adapted-tasks";
import { PrintButton } from "@/components/print-button";
import { AdaptedView } from "@/components/adapted/adapted-view";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Impressão da atividade em níveis" };

export default async function PrintLevelPage({ params }: { params: Promise<{ id: string; taskId: string }> }) {
  const prisma = await db();
  const { id, taskId } = await params;
  await planningContext(id);
  const task = await prisma.adaptedTask.findFirst({ where: { id: taskId, planningId: id } });
  if (!task) notFound();
  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/planejamento/${id}/niveis?lote=${task.batchId}`} className="">Níveis</BackLink>
        <PrintButton label="Imprimir ou salvar em PDF" />
      </div>
      {task.status !== "aprovada" ? <p className="mb-4 rounded-xl border-2 border-amber px-3 py-2 text-sm font-medium text-amber">RASCUNHO: ainda não aprovada pela equipe.</p> : null}
      <AdaptedView content={taskContent(task.content, task.title)} highlight icons forStudent />
    </div>
  );
}
