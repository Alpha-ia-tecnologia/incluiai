import { Check } from "lucide-react";
import { REVIEW_STATE } from "@/lib/dua/domain";
import type { StateTone } from "@/lib/scale";

export type VersionStep = {
  version: number;
  href: string;
  kind: "validado" | "em_revisao" | "rascunho";
  stateLabel: string;
  dates: ReadonlyArray<string>;
  current: boolean;
};

const MARKER: Record<StateTone, string> = {
  good: "hatch bg-signal-lime text-ink-strong",
  mid: "border-2 border-signal-yellow bg-signal-yellow-soft text-ink-strong",
  alert: "border-2 border-signal-orange bg-paper-raised text-ink-strong",
  info: "border-2 border-accent-sky bg-paper-raised text-ink-strong",
  neutral: "border-2 border-dashed border-line bg-paper-raised text-ink-soft",
};

export function VersionSteps({ steps, label }: { steps: ReadonlyArray<VersionStep>; label: string }) {
  if (!steps.length) return null;
  return (
    <div className="min-w-0 sm:overflow-x-auto">
      <ol aria-label={label} className="grid min-w-0 gap-3 sm:auto-cols-[minmax(8.5rem,1fr)] sm:grid-flow-col sm:gap-0">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          return (
            <li key={step.version} aria-current={step.current ? "step" : undefined} className="relative min-w-0">
              {!last ? (
                <>
                  <span aria-hidden className="absolute -bottom-3 left-[21px] top-[42px] border-l-2 border-dashed border-line sm:hidden" />
                  <span aria-hidden className="absolute left-[calc(50%+24px)] right-[calc(-50%+24px)] top-[21px] hidden border-t-2 border-dashed border-line sm:block" />
                </>
              ) : null}
              <a href={step.href} className="flex min-h-11 min-w-0 items-start gap-3 rounded-2xl p-1 transition-colors hover:bg-surface-muted sm:flex-col sm:items-center sm:px-2 sm:text-center">
                <span aria-hidden className={`relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${MARKER[REVIEW_STATE[step.kind].tone]}`}>
                  {step.kind === "validado" ? <Check size={17} strokeWidth={3} /> : step.version}
                </span>
                <span className="min-w-0 pb-1">
                  <span className="block text-sm font-medium leading-snug text-ink">Versão {step.version}{step.current ? <span className="font-normal text-ink-soft"> · atual</span> : null}</span>
                  <span className={`mt-0.5 block text-sm ${step.kind === "validado" ? "font-medium text-ink" : "text-ink-soft"}`}>{step.stateLabel}</span>
                  {step.dates.map((date) => <span key={date} className="mt-0.5 block text-sm leading-snug text-ink-soft">{date}</span>)}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
