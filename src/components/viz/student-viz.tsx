import { plural } from "@/lib/format";
import { criterionSplit, onlyPart, participationSplit, percentOf, type SplitSegment } from "@/lib/series";
import { DonutSummary, StackedBar, withSegmentColors } from "./charts";

type LessonEntry = { date: Date | string; participation?: string; criterionMet?: string };

/** Todas as aulas do mesmo tipo: uma frase, não um anel ou uma barra de 100% de uma cor só. */
function OnePart({ part }: { part: SplitSegment }) {
  return <p data-um-tipo className="text-sm leading-relaxed text-ink">{part.label} em {part.value === 1 ? "1 registro" : `todos os ${part.value} registros`}.</p>;
}

export function ParticipationDonut({ id, entries, size = 120 }: { id: string; entries: ReadonlyArray<LessonEntry>; size?: number }) {
  const split = participationSplit(entries);
  const only = onlyPart(split);
  if (only) return <OnePart part={only} />;
  const segments = withSegmentColors(split);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <DonutSummary
      id={id}
      segments={segments}
      size={size}
      label={`Participação em ${plural(total, "registro", "registros")}`}
      center={`${percentOf(segments[0].value, total) ?? 0}%`}
      caption={<>toda a<br />atividade</>}
      empty="Ainda sem registro de participação."
    />
  );
}

export function CriterionBar({ entries }: { entries: ReadonlyArray<LessonEntry> }) {
  const split = criterionSplit(entries);
  const only = onlyPart(split);
  if (only) return <OnePart part={only} />;
  return <StackedBar segments={withSegmentColors(split)} empty="Ainda sem registro de resultado." />;
}
