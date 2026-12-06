import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { taskContent } from "@/lib/adapted-tasks";
import { printSettings } from "@/lib/adapted-tasks-core";
import { readList } from "@/lib/format";
import { PrintButton } from "@/components/print-button";
import { AdaptedView } from "@/components/adapted/adapted-view";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Impressão da atividade adaptada" };

export default async function PrintAdaptedTaskPage({ params }: { params: Promise<{ id: string; taskId: string }> }) {
  const prisma = await db();
  const { id, taskId } = await params;
  await requireStudentPage(id, "Impressão de atividade adaptada");
  const task = await prisma.adaptedTask.findFirst({ where: { id: taskId, studentId: id } });
  if (!task) notFound();
  const options = readList(task.options);
  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/estudantes/${id}/atividades/adaptadas/${task.id}`} className="">Atividade adaptada</BackLink>
        <PrintButton label="Imprimir ou salvar em PDF" />
      </div>
      {task.status !== "aprovada" ? <p className="mb-4 rounded-xl border-2 border-amber px-3 py-2 text-sm font-medium text-amber">RASCUNHO: ainda não aprovada pela equipe.</p> : null}
      <AdaptedView content={taskContent(task.content, task.title)} highlight={options.includes("destacar_comando")} icons={options.includes("apoio_visual")} {...printSettings(options)} forStudent />
    </div>
  );
}
