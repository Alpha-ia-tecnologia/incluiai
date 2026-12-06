import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { supportInfo } from "@/lib/scale";

type Waiting = { id: string; text: string; targetSupport: number };

/**
 * Objetivos ainda sem aula registrada (Resumo e Evolução): uma linha cada, com a meta, que leva ao Plano.
 * Um cartão só diria "ainda sem registro" sobre uma grade vazia; os degraus aparecem com a primeira aula.
 * `anchors` mantém o endereço `#objetivo-…` (a Evolução recebe links do cabeçalho da ficha).
 */
export function ObjectivesWithoutLessons({ studentId, objectives, anchors = false, className = "" }: { studentId: string; objectives: readonly Waiting[]; anchors?: boolean; className?: string }) {
  if (!objectives.length) return null;
  return (
    <div data-sem-aula className={className}>
      <h3 className="text-sm font-medium text-ink">Ainda sem aula registrada</h3>
      <p className="mt-0.5 text-sm text-ink-soft">Os degraus aparecem com o primeiro registro de aula.</p>
      <ul className="mt-3 grid gap-0.5 rounded-2xl border border-line bg-paper-raised p-1.5">
        {objectives.map((objective) => (
          <li key={objective.id} id={anchors ? `objetivo-${objective.id}` : undefined} className="scroll-mt-6">
            <Link href={`/estudantes/${studentId}/ppi#objetivo-${objective.id}`} className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-surface-muted">
              <span className="min-w-0 flex-1">
                <span className="block leading-relaxed text-ink first-letter:uppercase">{objective.text}</span>
                <span className="block text-ink-soft">meta: {supportInfo(objective.targetSupport).label}</span>
              </span>
              <ChevronRight size={16} aria-hidden className="shrink-0 text-ink-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
