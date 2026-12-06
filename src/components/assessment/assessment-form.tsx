import type { ReactNode } from "react";
import { Save } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { Field } from "@/components/form-kit";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { AREAS, ITEMS, type Answers } from "@/lib/assessment";
import { SUPPORT_LEVELS } from "@/lib/scale";
import { inputCls, BUTTON_CLS, textareaCls } from "@/components/form-styles";

// No ActionForm: um aviso (menos de 5 itens, sessão terminada) não apaga o que já foi marcado.
export function AssessmentForm({ action, previous, notes = "", fromDraft = false, autosave }: {
  action: (previous: unknown, formData: FormData) => Promise<ActionResult>;
  previous: Answers | null;
  notes?: string;
  /** As respostas vêm do rascunho automático, não da última sondagem. */
  fromDraft?: boolean;
  autosave?: ReactNode;
}) {
  return (
    <ActionForm action={action} className="flex min-w-0 flex-col gap-6">
      {previous && !fromDraft ? <p className="rounded-xl bg-sky-soft/60 px-4 py-3 text-sm leading-relaxed text-ink">Os campos começam com as respostas da última sondagem. Mude o que mudou e deixe como não observado o que você não viu nesta aplicação.</p> : null}
      {AREAS.map((area) => (
        <fieldset key={area.key} className="grid min-w-0 gap-3 rounded-2xl border border-line p-4">
          <legend className="px-1 text-base font-medium text-ink">{area.label}</legend>
          {ITEMS.filter((item) => item.area === area.key).map((item) => (
            <div key={item.id} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center">
              <label htmlFor={`item-${item.id}`} className="text-sm leading-relaxed text-ink">{item.text}</label>
              <select id={`item-${item.id}`} name={`item-${item.id}`} defaultValue={previous?.[item.id] ?? ""} className={inputCls}>
                <option value="">Não observado</option>
                {SUPPORT_LEVELS.map((level) => <option key={level.level} value={level.level}>{level.level}. {level.label}</option>)}
              </select>
            </div>
          ))}
        </fieldset>
      ))}
      <Field id="sondagem-notas" label="Observações (opcional)" hint="Onde e como a observação foi feita, quem participou.">
        {(control) => <textarea {...control} name="notes" rows={3} maxLength={2000} defaultValue={notes} className={textareaCls} />}
      </Field>
      <div className="save-bar flex flex-wrap items-center gap-3">
        {autosave}
        <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando a sondagem…"><Save size={16} aria-hidden /> Salvar a sondagem</PendingButton>
      </div>
    </ActionForm>
  );
}
