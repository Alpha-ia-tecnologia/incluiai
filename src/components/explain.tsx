import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, Info, type LucideIcon } from "lucide-react";

export type StepItem = { icon: LucideIcon; label: string };

export function Steps({ items, label, className = "" }: { items: StepItem[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} className={`flex flex-wrap items-center gap-x-1.5 gap-y-2 ${className}`}>
      {items.map(({ icon: Icon, label: text }, index) => (
        <li key={text} className="flex items-center gap-1.5">
          <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-surface-muted px-3 py-1.5 text-sm text-ink">
            <Icon size={16} aria-hidden className="shrink-0 text-brand-strong" />
            {text}
          </span>
          {index < items.length - 1 ? <ChevronRight size={16} aria-hidden className="shrink-0 text-ink-soft" /> : null}
        </li>
      ))}
    </ol>
  );
}

/** Passos numa linha só, também no celular: o ícone em cima e o nome embaixo. */
export function StepLine({ items, label, className = "" }: { items: StepItem[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} data-passos-em-linha className={`grid auto-cols-fr grid-flow-col gap-1 sm:gap-2 ${className}`}>
      {items.map(({ icon: Icon, label: text }, index) => (
        <li key={text} className="flex min-w-0 items-start sm:items-center">
          <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center text-xs leading-snug text-ink sm:flex-row sm:gap-2 sm:text-left sm:text-sm">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-muted"><Icon size={16} aria-hidden className="text-brand-strong" /></span>
            <span className="min-w-0 break-words">{text}</span>
          </span>
          {index < items.length - 1 ? <ChevronRight size={16} aria-hidden className="mt-2.5 shrink-0 text-ink-soft sm:mt-0" /> : null}
        </li>
      ))}
    </ol>
  );
}

export type AssuranceItem = { icon: LucideIcon; text: string };

// Garantia é frase, não botão: texto com o ícone, sem borda nem fundo. No máximo
// duas à vista por tela (o visual-check confere).
export function Assurances({ items, label, className = "" }: { items: AssuranceItem[]; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={`flex flex-wrap gap-x-5 gap-y-1.5 ${className}`}>
      {items.map(({ icon: Icon, text }) => (
        <li key={text} data-garantia className="inline-flex items-start gap-1.5 text-sm text-surface-ink-soft">
          <Icon size={15} aria-hidden className="mt-0.5 shrink-0 text-surface-good" />
          {text}
        </li>
      ))}
    </ul>
  );
}

export function HowToRead({ summary = "Como ler", children, className = "" }: { summary?: string; children: ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full text-sm font-medium [&::-webkit-details-marker]:hidden text-action-ink">
        <Info size={15} aria-hidden className="shrink-0" />
        {summary}
        <ChevronDown size={15} aria-hidden className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" />
      </summary>
      <div className="mt-1 max-w-prose text-sm leading-relaxed text-surface-ink-soft">{children}</div>
    </details>
  );
}
