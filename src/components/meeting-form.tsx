"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { AGREED_MAX, FAMILY_OWNER, MEETING_PEOPLE, STEP_MAX } from "@/lib/meetings-core";
import { ActionForm } from "@/components/action-form";
import { ChoiceField, MultiChoiceField } from "@/components/choice-field";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, inputCls, textareaCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";

export type MeetingDefaults = { date: string; participants: string[]; agreed: string; step: string; owner: string; due: string; shared: boolean };

/** Registrar (ou corrigir) uma reunião. `id` separa os campos quando há mais de um formulário na página. */
export function MeetingForm({ id, action, team, today, defaults, messageId, editing = false }: {
  id: string;
  action: (previous: ActionResult<unknown> | null, formData: FormData) => Promise<ActionResult<unknown>>;
  team: { id: string; name: string }[];
  today: string;
  defaults: MeetingDefaults;
  messageId?: string;
  editing?: boolean;
}) {
  // Depois de salvar uma reunião nova, os campos que guardam a escolha no próprio componente voltam ao começo.
  const [turn, setTurn] = useState(0);
  const field = (name: string) => `${id}-${name}`;

  async function send(previous: ActionResult<unknown> | null, formData: FormData) {
    const result = await action(previous, formData);
    if (result.ok && !editing) setTurn((value) => value + 1);
    return result;
  }

  return (
    <ActionForm
      action={send}
      success={editing ? "Reunião corrigida." : "Reunião registrada."}
      fields={{ date: field("dia"), participants: field("quem"), agreed: field("combinado"), step: field("passo"), owner: field("responsavel"), due: field("prazo") }}
    >
      <div key={turn} className="grid gap-5">
        {messageId && !turn ? <input type="hidden" name="messageId" value={messageId} /> : null}
        <Field id={field("dia")} label="Dia da reunião">{(control) => <input {...control} type="date" name="date" required max={today} defaultValue={turn ? today : defaults.date} className={`${inputCls} max-w-52`} />}</Field>
        <div id={field("quem")} className="scroll-mt-40"><MultiChoiceField name="participants" label="Quem participou" options={MEETING_PEOPLE} required defaultValue={turn ? [] : defaults.participants} /></div>
        <Field id={field("combinado")} label="O que foi combinado">
          {(control) => <textarea {...control} name="agreed" rows={4} required maxLength={AGREED_MAX} defaultValue={turn ? "" : defaults.agreed} className={textareaCls} />}
        </Field>
        <fieldset className="grid gap-4 border-t border-line pt-4">
          <legend className="sr-only">Próximo passo</legend>
          <Field id={field("passo")} label="Próximo passo" note="opcional" hint="Vira pendência de quem ficar com ele.">
            {(control) => <input {...control} name="step" maxLength={STEP_MAX} defaultValue={turn ? "" : defaults.step} className={inputCls} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <ChoiceField id={field("responsavel")} name="owner" label="Com quem ficou" options={[...team.map((person) => ({ value: person.id, label: person.name })), FAMILY_OWNER]} defaultValue={turn ? "" : defaults.owner} placeholder="Escolha" />
            <Field id={field("prazo")} label="Até quando">{(control) => <input {...control} type="date" name="due" defaultValue={turn ? "" : defaults.due} className={inputCls} />}</Field>
          </div>
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
          <input type="checkbox" name="shared" defaultChecked={turn ? false : defaults.shared} className="size-5 shrink-0 accent-[var(--brand)]" />
          <span>A família vê no portal o que foi combinado</span>
        </label>
        <div><PendingButton className={editing ? BUTTON_CLS.secondary : BUTTON_CLS.primary} pendingText="Salvando…"><Save size={16} aria-hidden /> {editing ? "Salvar a correção" : "Registrar reunião"}</PendingButton></div>
      </div>
    </ActionForm>
  );
}
