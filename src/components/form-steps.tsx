import { Check } from "lucide-react";

export type FormStep = { href: string; label: string; filled: number; total: number; optional?: boolean };

// Passos de um formulário longo (estudo de caso), à esquerda: número, nome e
// quantas perguntas têm resposta. Completo vira ✓; começado fica em destaque
// suave. Os links levam ao trecho (e abrem o <details> em que ele estiver).
export function FormSteps({ label, title, steps, className = "" }: { label: string; title: string; steps: FormStep[]; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <p className="mb-2 px-3 text-sm font-medium text-ink">{title}</p>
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
