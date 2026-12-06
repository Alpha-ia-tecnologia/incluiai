import Link from "next/link";
import { ChevronRight, CircleCheck, Eye, Info, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui";
import { EVIDENCE_STATUS, type EvidenceGroup, type EvidenceStatus } from "@/lib/evidence";

// Os mesmos ícones das situações (StatusBadge): pendente é o triângulo do âmbar.
const ICON = { ok: CircleCheck, conferir: Eye, pendente: TriangleAlert, info: Info };

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  const Icon = ICON[status];
  return <Badge tone={EVIDENCE_STATUS[status].tone}><Icon size={12} aria-hidden /> {EVIDENCE_STATUS[status].label}</Badge>;
}

// Uma lista por grupo, uma linha por exigência: situação, o que é, o detalhe e a fonte. Com registro na
// ficha, o nome leva a ele e a linha inteira é o alvo do toque (sem uma linha a mais de "Ver o registro").
export function EvidenceList({ groups, studentId, tabs }: { groups: EvidenceGroup[]; studentId: string; tabs?: ReadonlySet<string> }) {
  return (
    <div className="grid min-w-0 gap-6">
      {groups.map((group) => (
        <section key={group.title} aria-labelledby={`dossie-${group.items[0].id}`} className="min-w-0">
          <h3 id={`dossie-${group.items[0].id}`} className="mb-3 text-base font-medium text-ink">{group.title}</h3>
          <ul className="min-w-0 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper">
            {group.items.map((item) => {
              const href = tabs?.has(item.tab) && item.status !== "info" ? `/estudantes/${studentId}${item.tab ? `/${item.tab}` : ""}` : null;
              return (
                <li key={item.id} data-evidencia className={`relative min-w-0 px-4 py-2.5 print:break-inside-avoid ${href ? "pr-9 hover:bg-surface-muted" : ""}`}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <EvidenceBadge status={item.status} />
                    <h4 className="min-w-0 text-sm font-medium leading-snug text-ink">
                      {href ? (
                        <Link href={href} className="underline-offset-4 after:absolute after:inset-0 hover:underline print:after:hidden">
                          <span className="sr-only">Ver o registro: </span>{item.label}
                        </Link>
                      ) : item.label}
                    </h4>
                  </div>
                  <p className="mt-1 text-sm leading-snug text-ink-soft">{item.detail} · {item.norm}</p>
                  {href ? <ChevronRight size={16} aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft print:hidden" /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
