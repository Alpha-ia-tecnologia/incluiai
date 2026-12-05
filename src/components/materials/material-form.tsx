"use client";

import { useActionState, useEffect, useRef } from "react";
import { BookOpen, LayoutGrid, ListChecks, ListOrdered, MessagesSquare, ShieldCheck, Sparkles, Thermometer, UserCheck, type LucideIcon } from "lucide-react";
import { generateMaterial } from "@/actions/materials";
import { ChoiceField } from "@/components/choice-field";
import { PendingButton } from "@/components/pending-button";
import { MATERIAL_CONTEXTS, MATERIAL_KINDS, MATERIAL_TOPICS, type MaterialKind } from "@/lib/material-content";
import { FormResult } from "@/components/form-kit";
import { labelCls, inputCls, BUTTON_CLS } from "@/components/form-styles";
import { Assurances } from "@/components/explain";
import { GENERATE_IMAGES_FIELD } from "@/lib/form-options";
import { withoutSupportCodes } from "@/lib/without-codes";

const ICONS: Record<MaterialKind, LucideIcon> = {
  rotina_visual: ListOrdered,
  sequencia_tarefa: ListChecks,
  historia_social: BookOpen,
  prancha_caa: MessagesSquare,
  quadro_escolhas: LayoutGrid,
  regulacao: Thermometer,
};


export function MaterialForm({ studentId, objectives, defaultContext, aiOn, aiConfigured, imagesOn }: {
  studentId: string;
  objectives: { id: string; description: string }[];
  defaultContext: string;
  aiOn: boolean;
  aiConfigured: boolean;
  imagesOn: boolean;
}) {
  const [result, action] = useActionState(generateMaterial.bind(null, studentId), null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  return (
    <form action={action} className="grid min-w-0 gap-6">
      <fieldset className="min-w-0">
        <legend className={labelCls}>Que material você quer criar?</legend>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MATERIAL_KINDS.map((item, index) => {
            const Icon = ICONS[item.kind];
            return (
              <label key={item.kind} className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-paper p-3 transition-colors hover:border-brand/40 has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
                <input type="radio" name="kind" value={item.kind} defaultChecked={index === 0} required className="sr-only" />
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong"><Icon size={18} /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{item.label}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">{item.description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <ChoiceField
          name="topic"
          label="Para qual situação ou conteúdo?"
          options={MATERIAL_TOPICS}
          placeholder="Escolha uma situação"
          otherLabel="Outra situação ou conteúdo"
          otherPlaceholder="Ex.: visita à biblioteca, frações com pizza"
          hint="Quanto mais específica, mais o material serve ao estudante."
        />
        <div className="min-w-0">
          <label htmlFor="objectiveId" className={labelCls}>Objetivo do plano (opcional)</label>
          <select id="objectiveId" name="objectiveId" defaultValue="" className={inputCls}>
            <option value="">Sem objetivo específico</option>
            {objectives.map((objective) => <option key={objective.id} value={objective.id}>{withoutSupportCodes(objective.description)}</option>)}
          </select>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">As atividades do material passam a apoiar este objetivo.</p>
        </div>
      </div>

      <fieldset className="min-w-0">
        <legend className={labelCls}>Onde o material será mais usado?</legend>
        <div className="flex flex-wrap gap-2">
          {MATERIAL_CONTEXTS.map((context) => (
            <label key={context.value} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-paper px-4 text-sm text-ink has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
              <input type="radio" name="context" value={context.value} defaultChecked={context.value === defaultContext} className="size-4 accent-[var(--brand)]" />
              {context.label}
            </label>
          ))}
        </div>
      </fieldset>

      {imagesOn ? (
        <label className="flex min-h-11 items-start gap-3 rounded-2xl bg-surface-muted/60 p-3 text-sm text-ink">
          <input type="checkbox" name={GENERATE_IMAGES_FIELD} defaultChecked className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" />
          <span>
            <span className="font-medium">Desenhar um pictograma para cada cartão</span>
            <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">Pela IA de imagens, só com a descrição do cartão, sem dado pessoal. De 1 a 3 minutos.</span>
          </span>
        </label>
      ) : (
        <p className="rounded-2xl bg-surface-muted/60 p-3 text-sm leading-relaxed text-ink-soft">As imagens dos cartões ainda não foram ligadas pela Secretaria. O material sai com a descrição de cada pictograma.</p>
      )}

      <div className="grid min-w-0 gap-3">
        {!aiConfigured ? <p className="text-sm leading-relaxed text-ink-soft">A IA ainda não foi ligada pela Secretaria: o material sai pelas regras da plataforma, a partir do perfil.</p> : null}
        <Assurances
          label="Como o material é criado"
          items={[
            ...(aiOn
              ? [
                  { icon: ShieldCheck, text: "Sem nomes nem dados pessoais" },
                  { icon: ShieldCheck, text: "Só a parte pedagógica do estudo de caso" },
                ]
              : []),
            { icon: UserCheck, text: "Sugestão até você aprovar" },
          ]}
        />
        <div>
          <PendingButton
            className={`${BUTTON_CLS.primary} shadow-e1`}
            pendingText={aiOn ? "Os agentes de IA estão criando o material e as atividades." : "Preparando o material…"}
            wait="material"
            imagesField={GENERATE_IMAGES_FIELD}
          >
            <Sparkles size={16} aria-hidden /> Criar material
          </PendingButton>
        </div>
      </div>

      <div ref={resultRef} tabIndex={-1} className="outline-none">
        <FormResult result={result} />
      </div>
    </form>
  );
}
