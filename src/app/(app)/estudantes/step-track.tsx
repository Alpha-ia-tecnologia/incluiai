import { TRAIL_STEPS } from "@/lib/student-journey";

// Etapa do acompanhamento numa linha da lista: seis traços (um por parte da
// trilha), cheios quando feitos, contornados na etapa atual, e o nome da etapa.
export function StepTrack({ stage }: { stage: { label: string; position: number; done: boolean[] } }) {
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className="flex gap-[3px]" aria-hidden>
        {TRAIL_STEPS.map((step, index) => (
          <span
            key={step.key}
            title={step.label}
            className={`h-1.5 w-3 rounded-full ${stage.done[index] ? "bg-brand" : index + 1 === stage.position ? "bg-paper-raised inset-ring-[1.5px] inset-ring-brand" : "bg-line"}`}
          />
        ))}
      </span>
      <span className="truncate text-xs text-ink-soft">
        <span className="sr-only">Etapa {stage.position} de {TRAIL_STEPS.length}: </span>{stage.label}
      </span>
    </span>
  );
}
