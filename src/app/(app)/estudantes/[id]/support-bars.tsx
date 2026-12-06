import { supportInfo } from "@/lib/scale";
import { StepColumns } from "@/components/viz/support-steps";

/** O apoio de que precisa em cada área: um degrau por área, com o nível em palavras ao lado. */
export function SupportBars({ rows }: { rows: ReadonlyArray<{ label: string; level: number }> }) {
  return (
    <ul className="grid min-w-0 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-1">
      {rows.map((row) => (
        <li key={row.label} className="flex min-w-0 items-center gap-3 text-sm">
          <StepColumns columns={[{ key: row.label, level: row.level }]} />
          <span className="min-w-0">
            <span className="block text-ink">{row.label}</span>
            <span className="block text-ink-soft">{supportInfo(row.level).label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
