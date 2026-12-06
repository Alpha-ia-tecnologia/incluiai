import { plural } from "@/lib/format";
import { criterionSplit, participationSplit, percentOf } from "@/lib/series";
import { DonutSummary, StackedBar, withSegmentColors } from "./charts";

type LessonEntry = { date: Date | string; participation?: string; criterionMet?: string };

export function ParticipationDonut({ id, entries, size = 120 }: { id: string; entries: ReadonlyArray<LessonEntry>; size?: number }) {
  const segments = withSegmentColors(participationSplit(entries));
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
  return <StackedBar segments={withSegmentColors(criterionSplit(entries))} empty="Ainda sem registro de resultado." />;
}
