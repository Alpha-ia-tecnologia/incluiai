import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/prisma";
import { orNotFound, requireStudentPage } from "@/lib/page-context";
import { changeableLesson } from "@/lib/records";
import { correctDiaryEntry, removeDiaryEntry } from "@/actions/diary";
import { firstName } from "@/lib/format";
import { DAY_MS, formatDate } from "@/lib/dates";
import { LESSON_EDIT_DAYS, lessonDayChoice, lessonDays, objectiveLabels } from "@/lib/lesson-log";
import { Card, PageHeader } from "@/components/ui";
import { BUTTON_CLS } from "@/components/form-styles";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BackLink } from "@/components/back-link";
import { DiaryForm } from "@/components/diary-form";

export const metadata: Metadata = { title: "Corrigir registro" };

// Corrigir ou excluir um registro de aula: só quem registrou, até 7 dias depois de salvar.
export default async function DiaryEntryPage({ params }: { params: Promise<{ id: string; entryId: string }> }) {
  const prisma = await db();
  const { id, entryId } = await params;
  const { user, student } = await requireStudentPage(id, "Corrigir registro de aula", { tab: "diario" });
  const entry = await orNotFound(changeableLesson(user, id, entryId));
  // O objetivo e a atividade do registro continuam na lista, mesmo que o objetivo tenha saído do plano ativo.
  const [objectives, activities] = await Promise.all([
    prisma.objective.findMany({
      where: { OR: [{ plan: { studentId: id, status: "ativo" }, status: "ativo" }, ...(entry.objectiveId ? [{ id: entry.objectiveId }] : [])] },
      select: { id: true, action: true, condition: true, criterion: true, dimension: true, targetSupport: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.activity.findMany({
      where: { studentId: id, OR: [{ status: "aceita" }, ...(entry.activityId ? [{ id: entry.activityId }] : [])] },
      select: { id: true, title: true },
    }),
  ]);
  const labels = objectiveLabels(objectives, student.name);
  const days = lessonDays();
  const until = new Date(entry.createdAt.getTime() + LESSON_EDIT_DAYS * DAY_MS);
  const back = `/estudantes/${id}/diario#registro-${entry.id}`;

  return (
    <div className="min-w-0 max-w-3xl">
      <BackLink href={back} className="mb-4">Registros</BackLink>
      <PageHeader level={2} title="Corrigir registro" lede={`Aula de ${formatDate(entry.date)}. Dá para corrigir ou excluir até ${formatDate(until)}.`} />
      <Card className="mb-6">
        <DiaryForm
          saveAction={correctDiaryEntry.bind(null, id, entry.id)}
          studentId={id}
          studentName={firstName(student.name)}
          objectives={objectives.map((objective) => ({ id: objective.id, label: labels.get(objective.id) ?? objective.action, criterion: objective.criterion }))}
          activities={activities}
          initialActivityId={entry.activityId ?? ""}
          initialObjectiveId={entry.objectiveId ?? ""}
          accountRole={entry.authorRole}
          viewerRole={user.role}
          tips={{}}
          days={days}
          defaults={{
            lessonDay: lessonDayChoice(entry.date, days),
            participation: entry.participation,
            supportLevel: entry.supportLevel,
            criterionMet: entry.criterionMet,
            note: entry.note ?? "",
            whatWorked: entry.whatWorked ?? "",
            recommendation: entry.recommendation ?? "",
          }}
        />
      </Card>
      <Card>
        <details>
          <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Excluir este registro</summary>
          <p className="my-3 text-sm leading-relaxed text-ink-soft">O registro sai do histórico, dos degraus e do painel. A exclusão fica anotada no histórico de acessos do estudante.</p>
          <ActionForm action={removeDiaryEntry.bind(null, id, entry.id)}>
            <PendingButton pendingText="Excluindo o registro…" className={BUTTON_CLS.danger}><Trash2 size={16} aria-hidden /> Excluir o registro</PendingButton>
          </ActionForm>
        </details>
      </Card>
    </div>
  );
}
