"use client";

import { Save } from "lucide-react";
import { saveAiPrices } from "@/actions/platform";
import type { ModelPrice } from "@/lib/ai-usage-core";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS, inputCls } from "@/components/form-styles";

type PricedModel = { model: string; saved: ModelPrice | null; standard: ModelPrice | null };

const typed = (value: number | null | undefined) => (value == null ? "" : String(value).replace(".", ","));

/** Câmbio e preço por milhão de tokens. Em branco, vale o preço público que a plataforma já conhece. */
export function PricesForm({ rate, models }: { rate: number | null; models: PricedModel[] }) {
  return (
    <ActionForm action={saveAiPrices} success="Preços salvos. A estimativa já usa os novos valores." className="grid max-w-3xl gap-5">
      <p className="text-sm leading-relaxed text-ink-soft">O custo é uma estimativa: a quantidade de texto que passou pela IA vezes o preço do fornecedor. A cobrança de verdade é a da fatura de cada serviço.</p>
      <div className="max-w-xs">
        <Field id="dolar" label="Dólar, em reais" note="opcional" hint="Preenchido, os custos aparecem em reais.">
          {(control) => <input {...control} name="rate" inputMode="decimal" defaultValue={typed(rate)} placeholder="5,42" autoComplete="off" className={inputCls} />}
        </Field>
      </div>
      {models.length ? (
        <fieldset className="grid gap-4">
          <legend className="mb-3 text-sm font-medium text-ink">Dólares por milhão de tokens</legend>
          {models.map(({ model, saved, standard }, index) => (
            <div key={model} className="grid gap-3 rounded-2xl bg-surface-muted p-4 sm:grid-cols-[minmax(0,1fr)_9rem_9rem] sm:items-end">
              <input type="hidden" name="model" value={model} />
              <p className="min-w-0 break-words text-sm text-ink sm:pb-3"><span className="font-mono">{model}</span>{standard || saved ? null : <span className="block text-amber">Sem preço cadastrado</span>}</p>
              <Field id={`entrada-${index}`} label={<>Entrada<span className="sr-only"> de {model}</span></>}>
                {(control) => <input {...control} name={`input:${model}`} inputMode="decimal" defaultValue={typed(saved?.input)} placeholder={typed(standard?.input)} autoComplete="off" className={inputCls} />}
              </Field>
              <Field id={`saida-${index}`} label={<>Saída<span className="sr-only"> de {model}</span></>}>
                {(control) => <input {...control} name={`output:${model}`} inputMode="decimal" defaultValue={typed(saved?.output)} placeholder={typed(standard?.output)} autoComplete="off" className={inputCls} />}
              </Field>
            </div>
          ))}
        </fieldset>
      ) : null}
      <div><PendingButton className={BUTTON_CLS.secondary} pendingText="Salvando…"><Save size={16} aria-hidden /> Salvar os preços</PendingButton></div>
    </ActionForm>
  );
}
