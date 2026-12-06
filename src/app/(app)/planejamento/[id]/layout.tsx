import type { ReactNode } from "react";
import type { Metadata } from "next";
import { NOT_FOUND_TITLE, titleWithin } from "@/lib/page-title";
import { planningContext, planningForTitle } from "@/lib/page-context";
import { SHARING } from "@/lib/dua/domain";
import { labelOf, toneOf } from "@/lib/scale";
import { formatDate } from "@/lib/dates";
import { Badge } from "@/components/ui";
import { PlanningTabs } from "@/components/dua/planning-tabs";
import { ReviewBadge } from "@/components/dua/badges";
import { BackLink } from "@/components/back-link";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const found = await planningForTitle((await params).id);
  if (!found) return {};
  return { title: "missing" in found ? NOT_FOUND_TITLE : titleWithin(found.name) };
}

export default async function PlanningLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { planning, current } = await planningContext(id);

  return (
    <>
      <BackLink href="/planejamento" className="mb-3">Planejamento DUA</BackLink>
      <div className="mb-4 rounded-2xl bg-surface-muted p-4 sm:p-5 print:hidden">
        <h1 className="font-display text-2xl font-medium tracking-tight text-ink sm:text-3xl">{planning.title}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Responsável: {planning.ownerName}
          {planning.className ? ` · ${planning.className}` : ""}
          {planning.collaboratorList.length ? ` · colaboração: ${planning.collaboratorList.map((item) => item.name).join(", ")}` : ""}
          {` · atualizado em ${formatDate(current.updatedAt)}`}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="neutral">Versão {current.version}</Badge>
          <ReviewBadge state={current.state} />
          <Badge tone={toneOf(SHARING, planning.sharing)}>{labelOf(SHARING, planning.sharing)}</Badge>
          {current.validatedAt ? <Badge tone="good">Validada por {current.validatedByName} em {formatDate(current.validatedAt)}</Badge> : null}
        </div>
      </div>
      <div className="mb-6">
        <PlanningTabs planningId={planning.id} />
      </div>
      {children}
    </>
  );
}
