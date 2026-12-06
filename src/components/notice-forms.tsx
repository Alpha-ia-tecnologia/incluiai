"use client";

import { useActionState } from "react";
import { EyeOff, Link2, Save } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { FormResult } from "@/components/form-kit";
import { choiceCls, BUTTON_CLS } from "@/components/form-styles";
import { Assurances } from "@/components/explain";

type Action = (previous: ActionResult | null, formData: FormData) => Promise<ActionResult>;

type Prefs = { notifyByEmail: boolean; weeklyCheckIn: boolean; weeklySummary: boolean };

const EMAIL_OFF = " (o envio por e-mail ainda não foi ligado pela Secretaria)";

/** `team`: quem tem a lista de pendências no Início e recebe os lembretes (não a família nem o terapeuta). */
export function NoticePrefsForm({ action, prefs, emailOn, family, team }: { action: Action; prefs: Prefs; emailOn: boolean; family: boolean; team: boolean }) {
  const [result, submit, pending] = useActionState(action, null);
  const { notifyByEmail, weeklyCheckIn, weeklySummary } = prefs;
  return (
    <form action={submit} className="grid gap-3">
      <label className={choiceCls}>
        <input type="checkbox" name="notifyByEmail" defaultChecked={notifyByEmail} disabled={!emailOn} className="size-5 shrink-0 accent-[var(--brand)]" />
        <span>Receber os avisos também por e-mail{emailOn ? "" : EMAIL_OFF}</span>
      </label>
      {team ? (
        <>
          <label className={choiceCls}>
            <input type="checkbox" name="weeklySummary" defaultChecked={weeklySummary} disabled={!emailOn} className="size-5 shrink-0 accent-[var(--brand)]" />
            <span>Resumo semanal por e-mail, às segundas: quantas pendências há na sua lista{emailOn ? "" : EMAIL_OFF}</span>
          </label>
          <p className="text-sm leading-relaxed text-ink-soft">Os lembretes de prazo e de frequência ficam no sino, no máximo um por estudante a cada semana. Por e-mail, eles vão contados no resumo.</p>
        </>
      ) : <input type="hidden" name="weeklySummary" value={weeklySummary ? "on" : ""} />}
      {family ? (
        <label className={choiceCls}>
          <input type="checkbox" name="weeklyCheckIn" defaultChecked={weeklyCheckIn} className="size-5 shrink-0 accent-[var(--brand)]" />
          <span>Mostrar a pergunta da semana no portal</span>
        </label>
      ) : <input type="hidden" name="weeklyCheckIn" value={weeklyCheckIn ? "on" : ""} />}
      <Assurances
        label="O que vai no e-mail"
        items={[
          { icon: Link2, text: team ? "Só o link e, no resumo, os números" : "O e-mail só traz o link" },
          { icon: EyeOff, text: "Sem nome, escola ou assunto" },
        ]}
      />
      <FormResult result={result} success="Preferências salvas." />
      <div><button type="submit" disabled={pending} className={BUTTON_CLS.secondary}><Save size={16} aria-hidden /> Salvar as preferências</button></div>
    </form>
  );
}
