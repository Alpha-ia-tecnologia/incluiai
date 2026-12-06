import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { decideStep } from "@/actions/objective-step";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS } from "@/components/form-styles";
import { STEP_DECISION, STEP_RULE, proposalText } from "@/lib/objective-step";
import { formatDate } from "@/lib/dates";
import { supportInfo } from "@/lib/scale";
import type { StepBox } from "@/lib/step-records";

const label = (level: number) => supportInfo(level).label;

/**
 * O próximo degrau, proposto pelos registros: onde a equipe trabalha, o que as atividades miram,
 * a proposta com um toque para decidir, o ritmo até a meta (só a equipe vê o Plano) e o histórico.
 */
export function ObjectiveStepBox({ studentId, objectiveId, action, box, editable }: { studentId: string; objectiveId: string; action: string; box: StepBox; editable: boolean }) {
  const { proposal } = box;
  const changing = proposal && proposal.direction !== "manter" ? proposal : null;
  const Icon = changing?.direction === "descer" ? ArrowDownLeft : ArrowUpRight;
  return (
    <div data-degrau className="mt-4 max-w-xl rounded-xl border border-line p-3.5">
      <p className="text-sm leading-relaxed text-ink">
        <span className="font-medium">Degrau de trabalho: {label(box.step)}</span>
        <span className="text-ink-soft">{box.aim < box.step ? ` · as atividades miram ${label(box.aim)}` : " · já é a meta do objetivo"}</span>
      </p>
      {proposal ? (
        <p data-proposta className="mt-1.5 text-sm leading-relaxed text-ink-soft">{proposalText(proposal)}</p>
      ) : box.step > box.target ? (
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          Com {STEP_RULE.lessons} aulas registradas{box.history.length ? " desde a última mudança" : ""}, a plataforma propõe o próximo degrau.
        </p>
      ) : null}
      {editable && changing ? (
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <ActionForm action={decideStep.bind(null, studentId, objectiveId, changing.direction)}>
            <PendingButton className={BUTTON_CLS.secondary} pendingText="Mudando o degrau…"><Icon size={16} aria-hidden /> {STEP_DECISION[changing.direction].button(changing.to)}<span className="sr-only">: {action}</span></PendingButton>
          </ActionForm>
          <ActionForm action={decideStep.bind(null, studentId, objectiveId, "manter")}>
            <PendingButton className={BUTTON_CLS.quiet} pendingText="Mantendo o degrau…">{STEP_DECISION.manter.button(changing.from)}<span className="sr-only">: {action}</span></PendingButton>
          </ActionForm>
        </div>
      ) : null}
      {box.pace ? <p data-ritmo className="mt-2 text-sm leading-relaxed text-ink-soft">{box.pace.text}</p> : null}
      {box.history.length ? (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-strong">Histórico dos degraus ({box.history.length})</summary>
          <ol className="mt-1 grid gap-2">
            {box.history.map((item) => (
              <li key={item.id} className="text-sm leading-relaxed text-ink">
                <span className="font-medium">{item.text}</span> · {formatDate(item.createdAt)}, {item.authorName}
                <span className="block text-ink-soft">{item.reason}</span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}
