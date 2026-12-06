import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { adjustObjective } from "@/actions/plan";
import { addDays, brDay } from "@/lib/dates";
import { OBJECTIVE_DUE_MAX_DAYS, objectiveDue } from "@/lib/objective-deadline";
import { SUPPORT_LEVELS } from "@/lib/scale";
import { param } from "@/lib/search-params";
import { Card, PageHeader } from "@/components/ui";
import { BUTTON_CLS, hintCls, inputCls, labelCls } from "@/components/form-styles";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BackLink } from "@/components/back-link";
import { ObjectiveFields } from "@/components/objective-fields";
import { FollowedByField } from "@/components/followed-by-field";
import { ACTION_ICONS } from "@/components/icons";

export const metadata: Metadata = { title: "Ajustar o objetivo" };

// Ajustar um objetivo do plano ativo: a frase, quem acompanha, até quando e os degraus de apoio.
export default async function AdjustObjectivePage({ params, searchParams }: { params: Promise<{ id: string; objectiveId: string }>; searchParams: Promise<{ voltar?: string | string[] }> }) {
  const prisma = await db();
  const [{ id, objectiveId }, query] = await Promise.all([params, searchParams]);
  const { can } = await requireStudentPage(id, "Ajustar objetivo do plano", { tab: "ppi" });
  const objective = await prisma.objective.findFirst({ where: { id: objectiveId, plan: { studentId: id, status: "ativo" } } });
  if (!objective || !can.edit) notFound();
  const reactivate = param(query.voltar) === "1" && objective.status !== "ativo";
  const today = brDay();
  const due = brDay(objectiveDue(objective));
  // Vencida, a data volta como sugestão de seis semanas a partir de hoje.
  const dueDefault = due > today ? due : addDays(today, 42);
  const save = adjustObjective.bind(null, id, objective.id, reactivate);

  return (
    <div className="min-w-0 max-w-3xl">
      <BackLink href={`/estudantes/${id}/ppi#objetivo-${objective.id}`} className="mb-4">Plano</BackLink>
      <PageHeader
        level={2}
        title="Ajustar o objetivo"
        lede={reactivate
          ? "O objetivo está em revisão. Ajuste o que for preciso; ao salvar, ele volta a ser trabalhado."
          : "Mude o que for preciso. Os registros de aula continuam ligados a este objetivo."}
      />
      <Card>
        <ActionForm action={save} fields={{ dueDay: "dueDay" }} className="grid min-w-0 gap-4 sm:grid-cols-2 [&>[role=alert]]:col-span-full [&>[role=status]]:col-span-full">
          <ObjectiveFields
            studentId={id}
            defaults={{ dimension: objective.dimension, action: objective.action, bnccCode: objective.bnccCode ?? "", condition: objective.condition, criterion: objective.criterion }}
          />
          <div className="min-w-0">
            <label htmlFor="dueDay" className={labelCls}>Até quando</label>
            <p id="dueDay-hint" className={hintCls}>A data-limite para alcançar o objetivo.</p>
            <input id="dueDay" name="dueDay" type="date" defaultValue={dueDefault} min={addDays(today, 1)} max={addDays(today, OBJECTIVE_DUE_MAX_DAYS - 1)} aria-describedby="dueDay-hint" className={inputCls} />
          </div>
          <div className="hidden sm:block" aria-hidden />
          <div className="min-w-0">
            <label htmlFor="currentSupport" className={labelCls}>Apoio no início do objetivo</label>
            <select id="currentSupport" name="currentSupport" defaultValue={objective.currentSupport} className={inputCls}>
              {SUPPORT_LEVELS.map((level) => <option key={level.level} value={level.level}>{level.label}</option>)}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="targetSupport" className={labelCls}>Apoio que queremos alcançar</label>
            <select id="targetSupport" name="targetSupport" defaultValue={objective.targetSupport} className={inputCls}>
              {SUPPORT_LEVELS.map((level) => <option key={level.level} value={level.level}>{level.label}</option>)}
            </select>
          </div>
          <FollowedByField defaultValue={objective.followedBy} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <PendingButton pendingText="Salvando o ajuste…" className={BUTTON_CLS.primary}>
              <ACTION_ICONS.salvar size={16} aria-hidden /> {reactivate ? "Salvar e voltar a trabalhar" : "Salvar o ajuste"}
            </PendingButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
