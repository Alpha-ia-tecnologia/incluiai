import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import type { JustifiedAccess } from "@/lib/privacy";
import { roleLabel } from "@/lib/roles";

export function JustifiedAccessList({ rows, linked }: { rows: JustifiedAccess[]; linked: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} data-acesso className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[10.5rem_minmax(0,1fr)] print:grid-cols-[10.5rem_minmax(0,1fr)]">
          <p className="tabular-nums text-ink-soft">{formatDateTime(row.at)}</p>
          <div className="min-w-0">
            <p className="text-ink"><span className="font-medium">{row.actor}</span> <span className="text-ink-soft">({roleLabel(row.role)})</span></p>
            <p className="text-ink-soft">{row.student.name ? <>{linked ? <Link href={`/estudantes/${row.student.id}`} className="text-ink underline-offset-4 hover:underline">{row.student.name}</Link> : row.student.name} · </> : "Estudante da "}{row.student.school}</p>
            <p className="mt-0.5 leading-relaxed text-ink">{row.reason}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
