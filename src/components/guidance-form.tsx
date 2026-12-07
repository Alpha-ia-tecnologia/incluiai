"use client";

import { useState } from "react";
import { History, Send } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import {
  ACCESSIBILITY_RESOURCE_OPTIONS, COMMUNICATION_OPTIONS, FACILITATOR_OPTIONS, POSITIONING_OPTIONS,
  SCHOOL_GUIDANCE_OPTIONS, SHARED_GOAL_OPTIONS, STRATEGIES_TO_TRY_OPTIONS, type ChoiceOption,
} from "@/lib/form-options";
import { ActionForm } from "@/components/action-form";
import { MultiChoiceField } from "@/components/choice-field";
import { BUTTON_CLS } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";

type FieldName = "communication" | "accessResources" | "positioning" | "facilitators" | "strategiesToTry" | "schoolGuidance" | "sharedGoals";
type Guidance = Record<FieldName, string>;

const GROUPS: { name: FieldName; label: string; options: ChoiceOption[]; optional?: boolean }[] = [
  { name: "communication", label: "Formas de comunicação mais eficazes", options: COMMUNICATION_OPTIONS },
  { name: "strategiesToTry", label: "Estratégias que podem ser testadas", options: STRATEGIES_TO_TRY_OPTIONS },
  { name: "schoolGuidance", label: "Orientações aplicáveis à escola", options: SCHOOL_GUIDANCE_OPTIONS },
  { name: "accessResources", label: "Recursos de acessibilidade utilizados", options: ACCESSIBILITY_RESOURCE_OPTIONS },
  { name: "facilitators", label: "Fatores que facilitam a participação", options: FACILITATOR_OPTIONS },
  { name: "sharedGoals", label: "Objetivos compartilhados escola-família", options: SHARED_GOAL_OPTIONS },
  { name: "positioning", label: "Necessidades de posicionamento / mobilidade", options: POSITIONING_OPTIONS, optional: true },
];

/** A orientação à escola em grupos recolhidos; `last` é a última enviada, para começar dela. */
export function GuidanceForm({ action, last }: {
  action: (previous: ActionResult<unknown> | null, formData: FormData) => Promise<ActionResult<unknown>>;
  last: { date: string; values: Guidance } | null;
}) {
  // Trocar a chave remonta os grupos: com a última orientação, ou vazios depois do envio.
  const [start, setStart] = useState<{ turn: number; values: Guidance | null }>({ turn: 0, values: null });
  const restart = (values: Guidance | null) => setStart(({ turn }) => ({ turn: turn + 1, values }));

  async function send(previous: ActionResult<unknown> | null, formData: FormData) {
    const result = await action(previous, formData);
    if (result.ok) restart(null);
    return result;
  }

  return (
    <>
      {last ? (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {start.values ? (
            <>
              <p role="status" className="text-sm text-ink">Preenchido com a orientação de {last.date}.</p>
              <button type="button" onClick={() => restart(null)} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline underline-offset-4">Começar do zero</button>
            </>
          ) : (
            <button type="button" onClick={() => restart(last.values)} className={BUTTON_CLS.secondary}><History size={16} aria-hidden /> Começar da última orientação</button>
          )}
        </div>
      ) : null}
      <ActionForm action={send} success="Orientação enviada para a equipe escolar.">
        <div key={start.turn} className="divide-y divide-line border-y border-line">
          {GROUPS.map(({ name, label, options, optional }, index) => (
            <MultiChoiceField key={name} name={name} label={label} options={options} required={!optional} defaultValue={start.values?.[name] ?? []} collapsible defaultOpen={index === 0 && !start.values} />
          ))}
        </div>
        <div className="mt-5">
          <PendingButton className={BUTTON_CLS.primary} pendingText="Enviando a orientação…">
            <Send size={16} aria-hidden /> Enviar para a equipe escolar
          </PendingButton>
        </div>
      </ActionForm>
    </>
  );
}
