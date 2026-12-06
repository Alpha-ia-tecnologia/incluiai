import type { Metadata } from "next";
import { FilePen, FileUp, Wand2 } from "lucide-react";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { studentAI } from "@/lib/agents/capabilities";
import { adaptTask } from "@/actions/adapted-tasks";
import { Card, PageHeader } from "@/components/ui";
import { PillLink } from "@/components/pill-link";
import { ConsentNote } from "@/components/consent-note";
import { AdaptForm } from "@/components/adapted/adapt-form";
import { Steps } from "@/components/explain";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = { title: "Adaptar atividade" };

export default async function AdaptTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const prisma = await db();
  const { id } = await params;
  await requireStudentPage(id, "Adaptar atividade da turma", { tab: "atividades" });
  const [ai, objectives] = await Promise.all([
    studentAI(id),
    prisma.objective.findMany({ where: { plan: { studentId: id, status: "ativo" }, status: "ativo" }, select: { id: true, description: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return (
    <>
      <BackLink href={`/estudantes/${id}/atividades`}>Atividade</BackLink>
      <PageHeader level={2} title="Adaptar uma atividade ou prova da turma" actions={<PillLink slug="adaptar-prova" />} />
      <Steps
        label="Como funciona"
        className="mb-6 max-w-3xl"
        items={[
          { icon: FileUp, label: "Foto, PDF ou texto da turma" },
          { icon: Wand2, label: "Adapta ao jeito do estudante" },
          { icon: FilePen, label: "Você revisa antes de usar" },
        ]}
      />
      <Card className="max-w-3xl">
        <ConsentNote show={ai.waitingConsent.text} />
        <AdaptForm action={adaptTask.bind(null, { studentId: id })} canRead={ai.files} aiOn={ai.text} objectives={objectives} adaptLabel="Adaptar para o estudante" />
      </Card>
    </>
  );
}
