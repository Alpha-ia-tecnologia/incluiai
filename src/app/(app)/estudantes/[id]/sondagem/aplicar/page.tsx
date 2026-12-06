import type { Metadata } from "next";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { answersOf } from "@/lib/assessments";
import { ITEMS, type Answers } from "@/lib/assessment";
import { loadDraft } from "@/lib/form-drafts";
import { draftReader } from "@/lib/form-draft";
import { applyAssessment } from "@/actions/assessments";
import { discardFormDraft, saveFormDraft } from "@/actions/form-draft";
import { Card, PageHeader } from "@/components/ui";
import { AssessmentForm } from "@/components/assessment/assessment-form";
import { BackLink } from "@/components/back-link";
import { DraftAutosave } from "@/components/draft-autosave";
import { DraftRestored } from "@/components/draft-restored";

export const metadata: Metadata = { title: "Aplicar sondagem" };

export default async function ApplyAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const prisma = await db();
  const { id } = await params;
  const { user } = await requireStudentPage(id, "Aplicar sondagem", { need: "edit", otherwise: `/estudantes/${id}/sondagem` });
  const [latest, draft] = await Promise.all([
    prisma.assessment.findFirst({ where: { studentId: id }, orderBy: { appliedAt: "desc" } }),
    loadDraft(user, id, "sondagem"),
  ]);
  // A sondagem em andamento (rascunho automático) volta com o que já foi marcado.
  const read = draft ? draftReader(draft.fields) : null;
  const fromDraft: Answers | null = read ? Object.fromEntries(ITEMS.flatMap((item) => {
    const value = read.get(`item-${item.id}`) ?? "";
    return /^[0-5]$/.test(value) ? [[item.id, Number(value)]] : [];
  })) : null;
  return (
    <>
      <BackLink href={`/estudantes/${id}/sondagem`}>Sondagem</BackLink>
      <PageHeader level={2} title={latest ? "Reavaliação" : "Linha de base"} lede="Para cada item, marque o apoio de que o estudante precisa hoje, do que você observou nas aulas e no AEE. Aplicam juntos o AEE e o professor da sala comum." />
      {draft ? <div className="max-w-3xl"><DraftRestored savedAt={draft.updatedAt} discard={discardFormDraft.bind(null, id, "sondagem", `/estudantes/${id}/sondagem/aplicar`)} /></div> : null}
      <Card className="max-w-3xl">
        <AssessmentForm
          key={draft ? "rascunho" : "salvo"}
          action={applyAssessment.bind(null, id)}
          previous={fromDraft ?? (latest ? answersOf(latest.answers) : null)}
          notes={read?.get("notes") ?? ""}
          fromDraft={Boolean(draft)}
          autosave={<DraftAutosave save={saveFormDraft.bind(null, id, "sondagem")} savedAt={draft ? draft.updatedAt.toISOString() : null} />}
        />
      </Card>
    </>
  );
}
