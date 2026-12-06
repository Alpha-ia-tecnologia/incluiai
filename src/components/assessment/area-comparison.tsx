import type { AreaKey } from "@/lib/assessment";
import { decimal } from "@/lib/format";
import { StepColumns } from "@/components/viz/support-steps";

export function AreaComparison({ rows }: { rows: { area: AreaKey; label: string; start: number | null; end: number | null; change: number | null }[] }) {
  const shown = rows.filter((row) => row.start !== null || row.end !== null);
  if (!shown.length) return <p className="text-sm text-ink-soft">Nenhuma área observada ainda.</p>;
  return (
    <ul data-area-apoio className="grid min-w-0 gap-5">
      {shown.map((row) => (
        <li key={row.area} className="flex min-w-0 items-center gap-3">
          {/* Nos degraus, da esquerda para a direita: a linha de base e agora (médias arredondadas). */}
          <StepColumns columns={[row.start, row.end].flatMap((level, index) => (level === null ? [] : [{ key: index ? "agora" : "inicio", level }]))} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">{row.label}</p>
            <p className="mt-1 text-sm text-ink-soft">
              {row.start !== null && row.end !== null && row.change !== null
                ? `Linha de base ${decimal(row.start)}, agora ${decimal(row.end)}: ${row.change > 0 ? `precisa de ${decimal(row.change)} ${row.change === 1 ? "nível" : "níveis"} de apoio a menos` : row.change < 0 ? `precisa de ${decimal(-row.change)} ${row.change === -1 ? "nível" : "níveis"} de apoio a mais` : "o apoio está igual"}.`
                : `Apoio médio: ${decimal((row.end ?? row.start) as number)}.`}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
