import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { adjustActivityAction } from "@/actions/activities";
import { ADJUST_LIMITS, activityText } from "@/lib/activity-adjust";
import { CONTEXTS, labelOf } from "@/lib/scale";
import { Badge, Card, PageHeader } from "@/components/ui";
import { BUTTON_CLS, hintCls, inputCls, labelCls, textareaCls } from "@/components/form-styles";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BackLink } from "@/components/back-link";
import { ACTION_ICONS } from "@/components/icons";

export const metadata: Metadata = { title: "Ajustar a atividade" };

const FIELDS = {
  title: "title",
  durationMinutes: "durationMinutes",
  steps: "steps",
  responseForm: "responseForm",
  successCriterion: "successCriterion",
} as const;

// Ajustar antes de usar: o texto da sugestão vira o da equipe, e a sugestão como veio fica guardada.
export default async function AdjustActivityPage({ params }: { params: Promise<{ id: string; activityId: string }> }) {
  const prisma = await db();
  const { id, activityId } = await params;
  await requireStudentPage(id, "Ajustar atividade", { tab: "atividades" });
  const activity = await prisma.activity.findFirst({ where: { id: activityId, studentId: id, status: { in: ["sugerida", "aceita"] } } });
  if (!activity) notFound();
  const text = activityText(activity);
  const suggested = activity.status === "sugerida";
  const save = adjustActivityAction.bind(null, id, activity.id);

  return (
    <div className="min-w-0 max-w-3xl">
      <BackLink href={`/estudantes/${id}/atividades#atividade-${activity.id}`} className="mb-4">Atividades</BackLink>
      <PageHeader
        level={2}
        title="Ajustar a atividade"
        lede={suggested
          ? "Mude o que precisar para a sua turma. A sugestão como veio fica guardada, e a atividade passa a ser a escolhida."
          : "Mude o que precisar para a sua turma. A sugestão como veio fica guardada."}
      />
      <Card>
        <p className="mb-5"><Badge tone="neutral">{labelOf(CONTEXTS, activity.context)}</Badge></p>
        <ActionForm action={save} fields={FIELDS} className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-[1fr_9rem]">
            <div className="min-w-0">
              <label htmlFor="title" className={labelCls}>Nome da atividade</label>
              <input id="title" name="title" defaultValue={text.title} maxLength={ADJUST_LIMITS.title} className={inputCls} />
            </div>
            <div className="min-w-0">
              <label htmlFor="durationMinutes" className={labelCls}>Duração (min)</label>
              <input id="durationMinutes" name="durationMinutes" type="number" inputMode="numeric" min={ADJUST_LIMITS.minutes.min} max={ADJUST_LIMITS.minutes.max} defaultValue={text.durationMinutes} className={inputCls} />
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="steps" className={labelCls}>Como fazer</label>
            <p id="steps-hint" className={hintCls}>Um passo por linha, na ordem.</p>
            <textarea id="steps" name="steps" rows={Math.max(5, text.steps.length + 1)} defaultValue={text.steps.join("\n")} aria-describedby="steps-hint" className={`${textareaCls} field-sizing-content`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="materials" className={labelCls}>Materiais necessários</label>
            <p id="materials-hint" className={hintCls}>Um por linha.</p>
            <textarea id="materials" name="materials" rows={Math.max(3, text.materials.length + 1)} defaultValue={text.materials.join("\n")} aria-describedby="materials-hint" className={`${textareaCls} field-sizing-content`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="responseForm" className={labelCls}>Como o estudante pode responder</label>
            <textarea id="responseForm" name="responseForm" rows={2} maxLength={ADJUST_LIMITS.text} defaultValue={text.responseForm} className={`${textareaCls} field-sizing-content`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="successCriterion" className={labelCls}>O que observar no resultado</label>
            <textarea id="successCriterion" name="successCriterion" rows={2} maxLength={ADJUST_LIMITS.text} defaultValue={text.successCriterion} className={`${textareaCls} field-sizing-content`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="planB" className={labelCls}>Se a atividade não funcionar <span className="font-normal text-ink-soft">(opcional)</span></label>
            <textarea id="planB" name="planB" rows={2} maxLength={ADJUST_LIMITS.text} defaultValue={text.planB} className={`${textareaCls} field-sizing-content`} />
          </div>
          <div>
            <PendingButton pendingText="Salvando o ajuste…" className={BUTTON_CLS.primary}>
              <ACTION_ICONS.salvar size={16} aria-hidden /> {suggested ? "Salvar e usar esta atividade" : "Salvar o ajuste"}
            </PendingButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
