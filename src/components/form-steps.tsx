import { Check, ChevronDown } from "lucide-react";

export type FormStep = { href: string; label: string; filled: number; total: number; optional?: boolean };

// Passos de um formulário longo (estudo de caso), à esquerda: número, nome e
// quantas perguntas têm resposta. Completo vira ✓; começado fica em destaque
// suave. Os links levam ao trecho (e abrem o <details> em que ele estiver).
export function FormSteps({ label, title, steps, className = "" }: { label: string; title?: string; steps: FormStep[]; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      {title ? <p className="mb-2 px-3 text-sm font-medium text-ink">{title}</p> : null}
      <ol className="space-y-0.5">
        {steps.map((step, index) => {
          const state = step.filled >= step.total ? "done" : step.filled > 0 ? "doing" : "todo";
          return (
            <li key={step.href}>
              <a href={step.href} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-muted">
                <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums ${state === "done" ? "bg-brand text-white" : state === "doing" ? "bg-brand-soft text-brand-strong inset-ring inset-ring-brand/40" : "inset-ring inset-ring-line text-ink-soft"}`}>
                  {state === "done" ? <Check size={14} strokeWidth={2.5} /> : index + 1}
                </span>
                <span className="min-w-0 flex-1 leading-snug text-ink">
                  {step.label}{step.optional ? <span className="text-ink-soft"> · opcional</span> : null}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                  {step.filled}/{step.total}<span className="sr-only"> {state === "done" ? "respondidas, completo" : "respondidas"}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Abaixo de 1280 px não há coluna para os passos: ficam fechados no alto do formulário, em "Passos do …",
 * com quantos estão completos. Os mesmos links levam ao trecho.
 */
export function FormStepsMenu({ label, title, steps, className = "" }: { label: string; title: string; steps: FormStep[]; className?: string }) {
  const done = steps.filter((step) => step.filled >= step.total).length;
  return (
    <details data-passos className={`group rounded-2xl border border-line bg-paper-raised ${className}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="font-medium text-ink">{title}</span>
        <span className="text-ink-soft">· {done} de {steps.length} completos</span>
        <ChevronDown size={16} aria-hidden className="ml-auto shrink-0 text-ink-soft transition-transform group-open:rotate-180" />
      </summary>
      <FormSteps label={label} steps={steps} className="border-t border-line p-1.5" />
    </details>
  );
}
