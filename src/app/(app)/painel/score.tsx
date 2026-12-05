import { ArrowDown, ArrowUp, Minus, type LucideIcon } from "lucide-react";
import type { Dashboard } from "@/lib/dashboard";
import { RECORD_GAP_DAYS } from "@/lib/student-alerts";
import { AREA_ICONS, PART_ICONS } from "@/components/icons";

// Placar do Painel: os quatro números que a coordenação olha primeiro, cada um
// "N de total". A comparação com antes só aparece onde há histórico para ela
// (o registro das duas semanas anteriores); nos outros, o percentual.
type Cell = { key: string; icon: LucideIcon; label: string; value: number; change?: number };

function Change({ value }: { value: number }) {
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : Minus;
  // A seta diz para onde foi; a cor fica para o limite cruzado (os avisos), não para a oscilação.
  const text = value === 0 ? "igual às 2 semanas anteriores" : `${value > 0 ? "+" : "−"}${Math.abs(value)} que nas 2 semanas anteriores`;
  return <span className="inline-flex items-center gap-1"><Icon size={14} aria-hidden className="shrink-0" />{text}</span>;
}

export function ScoreStrip({ data }: { data: Dashboard }) {
  const { overview: o, questions: q } = data;
  const done = (key: string) => q.coverage.steps.find((step) => step.key === key)?.done ?? 0;
  const records = done("registro");
  const cells: Cell[] = [
    { key: "censo", icon: AREA_ICONS.censo, label: "Prontos para o Censo", value: q.coverage.censusBacked },
    { key: "estudo", icon: PART_ICONS.estudoDeCaso, label: "Com estudo de caso", value: done("estudo") },
    { key: "plano", icon: PART_ICONS.plano, label: "Com plano ativo", value: o.withActivePlan },
    { key: "registro", icon: PART_ICONS.registro, label: `Registro nos últimos ${RECORD_GAP_DAYS} dias`, value: records, change: records - q.coverage.recordsBefore },
  ];
  return (
    <section aria-label="Números principais" className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cells.map(({ key, icon: Icon, label, value, change }) => (
        <div key={key} className="min-w-0 rounded-2xl border border-line bg-paper-raised px-5 py-4">
          <p className="flex items-center gap-2 text-sm text-ink-soft"><Icon size={16} aria-hidden className="shrink-0" />{label}</p>
          <p className="mt-2 text-sm text-ink-soft"><b className="font-display text-3xl font-bold tracking-tight text-ink tabular-nums">{value}</b> de {o.students}</p>
          <p className="mt-1 text-sm leading-snug text-ink-soft">
            {change === undefined ? `${o.students ? Math.round((value / o.students) * 100) : 0}% dos estudantes` : <Change value={change} />}
          </p>
        </div>
      ))}
    </section>
  );
}
