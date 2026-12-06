import { ArrowDown, ArrowUp, Equal, type LucideIcon } from "lucide-react";
import type { Dashboard } from "@/lib/dashboard";
import { formatDateShort } from "@/lib/dates";
import { SCORE_CELLS, type Score } from "@/lib/panel-overview";
import { AREA_ICONS, PART_ICONS } from "@/components/icons";

// Placar do Painel: os quatro números que a coordenação olha primeiro, cada um
// "N de total" e comparado com o início do período escolhido na barra. Com todo
// o histórico não há início, e o placar só mostra o número.
const ICONS: Record<keyof Score, LucideIcon> = {
  censo: AREA_ICONS.censo,
  estudo: PART_ICONS.estudoDeCaso,
  plano: PART_ICONS.plano,
  registro: PART_ICONS.registro,
};

function Change({ value, since }: { value: number; since: string }) {
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : Equal;
  // A seta diz para onde foi; a cor fica para o limite cruzado (os avisos), não para a oscilação.
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
      <Icon size={14} aria-hidden className="shrink-0" />
      {value === 0 ? "igual" : `${value > 0 ? "+" : "−"}${Math.abs(value)}`} desde {since}
    </span>
  );
}

export function ScoreStrip({ data }: { data: Dashboard }) {
  const { overview: o, score } = data;
  const since = score.since ? formatDateShort(score.since) : null;
  return (
    <section aria-label="Números principais" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {SCORE_CELLS.map(({ key, label }) => {
        const Icon = ICONS[key];
        const change = score.change?.[key];
        return (
          // flex-col + mt-auto: rótulo que quebra em duas linhas não desalinha o número dos vizinhos.
          <div key={key} className="flex min-w-0 flex-col rounded-2xl border border-line bg-paper-raised px-4 py-3 sm:px-5">
            <p className="flex items-start gap-2 text-sm text-ink-soft"><Icon size={16} aria-hidden className="mt-0.5 shrink-0" />{label}</p>
            <p className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-1 text-sm text-ink-soft">
              <span><b className="font-display text-3xl font-bold tracking-tight text-ink tabular-nums">{score.now[key]}</b> de {o.students}</span>
              {change === undefined || !since ? null : <Change value={change} since={since} />}
            </p>
          </div>
        );
      })}
    </section>
  );
}
