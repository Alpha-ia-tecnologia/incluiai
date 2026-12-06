import type { Metadata } from "next";
import { ChevronDown, EyeOff, Lock } from "lucide-react";
import { planningContext } from "@/lib/page-context";
import { collaboratorOptions, planningHistory } from "@/lib/dua/plannings";
import { APPLICATION_STATE_CHANGED, EXECUTION_STATE, REVIEW_STATE, type ReviewState } from "@/lib/dua/domain";
import { labelOf } from "@/lib/scale";
import { formatDate, formatDateTime } from "@/lib/dates";
import { roleLabel } from "@/lib/roles";
import { Card, SectionTitle } from "@/components/ui";
import { ReviewBadge } from "@/components/dua/badges";
import { VersionSummary } from "@/components/dua/history/version-summary";
import { CollaboratorsForm } from "@/components/dua/history/collaborators-form";
import { DataBoard, DataCard } from "@/components/viz/cards";
import { type VersionStep, VersionSteps } from "./version-steps";
import { Assurances, HowToRead } from "@/components/explain";

const OBJECT_TYPE_LABEL: Record<string, string> = {
  planejamento: "Planejamento",
  versao: "Versão",
  aplicacao: "Aplicação",
  apoio: "Apoio individual",
  evidencia: "Evidência",
  material: "Material",
  sugestao: "Sugestão",
};


const detailText = (action: string, detail: string | null) => {
  if (!detail) return null;
  if (action === APPLICATION_STATE_CHANGED) return `Nova situação: ${labelOf(EXECUTION_STATE, detail)}`;
  return detail;
};

export const metadata: Metadata = { title: "Versões e histórico" };

export default async function HistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, planning, access } = await planningContext(id);
  const [history, options] = await Promise.all([planningHistory(user, id), access.share ? collaboratorOptions(user, id) : Promise.resolve([])]);

  const latestVersion = history.versions[0]?.version ?? null;
  const steps: VersionStep[] = [...history.versions].reverse().map((version) => ({
    version: version.version,
    href: `#versao-${version.version}`,
    kind: version.state as ReviewState,
    stateLabel: labelOf(REVIEW_STATE, version.state),
    dates: [
      `Criada em ${formatDate(version.createdAt)}`,
      version.validatedAt ? `Validada em ${formatDate(version.validatedAt)}` : version.submittedAt ? `Enviada para revisão em ${formatDate(version.submittedAt)}` : null,
    ].filter((item): item is string => item !== null),
    current: version.version === latestVersion,
  }));
  const validatedCount = history.versions.filter((version) => version.state === "validado").length;

  return (
    <div className="grid min-w-0 gap-8">
      <section aria-labelledby="versoes-titulo" className="min-w-0">
        <h2 id="versoes-titulo" className="mb-3 font-display text-xl font-medium text-ink">Versões</h2>
        <Assurances label="Como as versões funcionam" items={[{ icon: Lock, text: "Versão validada não muda mais" }]} />
        <p className="mb-4 mt-1.5 max-w-prose text-sm leading-relaxed text-ink-soft">Editar abre a versão seguinte; aplicações e materiais ficam na versão em que foram feitos.</p>
        {steps.length ? (
          <DataBoard className="mb-4">
            <DataCard
              title="Linha do tempo das versões"
              hint={`${steps.length === 1 ? "1 versão" : `${steps.length} versões`}, ${validatedCount === 1 ? "1 validada" : `${validatedCount} validadas`}.`}
            >
              <VersionSteps steps={steps} label="Versões do planejamento, da mais antiga à atual" />
            </DataCard>
          </DataBoard>
        ) : null}
        <ol className="grid min-w-0 gap-3">
          {history.versions.map((version) => {
            const state = version.state as ReviewState;
            return (
              <li key={version.id} id={`versao-${version.version}`} className="min-w-0 scroll-mt-20">
                <Card className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h3 className="text-base font-medium text-ink">Versão {version.version}</h3>
                    <ReviewBadge state={state} />
                    {state === "validado" ? <span className="inline-flex items-center gap-1 text-sm text-ink-soft"><Lock size={12} aria-hidden /> não muda mais</span> : null}
                  </div>
                  <dl className="mt-2 grid min-w-0 gap-1 text-sm">
                    <div className="min-w-0"><dt className="inline font-medium text-ink">Criada: </dt><dd className="inline text-ink-soft">por {version.createdByName} em {formatDate(version.createdAt)}</dd></div>
                    <div className="min-w-0"><dt className="inline font-medium text-ink">Última edição: </dt><dd className="inline text-ink-soft">por {version.updatedByName} em {formatDateTime(version.updatedAt)}</dd></div>
                    {version.submittedAt ? <div className="min-w-0"><dt className="inline font-medium text-ink">Enviada para revisão: </dt><dd className="inline text-ink-soft">em {formatDate(version.submittedAt)}</dd></div> : null}
                    {version.validatedAt ? <div className="min-w-0"><dt className="inline font-medium text-ink">Validada: </dt><dd className="inline text-ink-soft">por {version.validatedByName ?? "—"} em {formatDateTime(version.validatedAt)}</dd></div> : null}
                  </dl>
                  <details className="group mt-3 rounded-xl border border-line bg-paper">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden">
                      <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
                      Ver o conteúdo da versão {version.version} (somente leitura)
                    </summary>
                    <div className="border-t border-line p-3">
                      <VersionSummary content={version.content} />
                    </div>
                  </details>
                </Card>
              </li>
            );
          })}
        </ol>
      </section>

      <Card className="min-w-0">
        <SectionTitle>Colaboração</SectionTitle>
        <p className="max-w-3xl text-sm text-ink-soft">Colaboradores editam com o responsável, {planning.ownerName}.</p>
        <HowToRead summary="Quem edita, valida e lê" className="mb-3">
          Professores, coordenação e gestão colaboradores também podem validar. O restante da equipe da escola, inclusive a da turma, só lê o planejamento quando ele está compartilhado.
        </HowToRead>
        {access.share ? (
          <CollaboratorsForm
            planningId={planning.id}
            options={options.map((item) => ({ id: item.id, name: item.name, roleLabel: roleLabel(item.role) }))}
            selected={planning.collaboratorList.map((item) => item.id)}
          />
        ) : (
          <>
            <p className="text-sm text-ink">{planning.collaboratorList.length ? `Colaboram: ${planning.collaboratorList.map((item) => item.name).join(", ")}.` : "Sem colaboradores."}</p>
            <p className="mt-1 text-sm text-ink-soft">Só o responsável ou a coordenação definem quem colabora.</p>
          </>
        )}
      </Card>

      <section aria-labelledby="eventos-titulo" className="min-w-0">
        <h2 id="eventos-titulo" className="mb-3 font-display text-xl font-medium text-ink">Histórico de ações</h2>
        <Assurances label="Privacidade do histórico" className="mb-4" items={[{ icon: EyeOff, text: "Sem nomes de estudantes" }]} />
        {history.events.length ? (
          <ol className="grid min-w-0 max-w-3xl gap-2">
            {history.events.map((event) => {
              const detail = detailText(event.action, event.detail);
              return (
                <li key={event.id} className="min-w-0 rounded-xl border border-line bg-paper-raised px-4 py-3 text-sm">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 break-words text-ink">
                      <span className="font-medium">{event.actorName}</span> <span className="text-ink-soft">({roleLabel(event.role)})</span> {event.action}
                    </p>
                    <time dateTime={event.createdAt.toISOString()} className="shrink-0 text-sm text-ink-soft">{formatDateTime(event.createdAt)}</time>
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {OBJECT_TYPE_LABEL[event.objectType] ?? event.objectType}{event.versionNumber ? ` · versão ${event.versionNumber}` : ""}
                  </p>
                  {detail ? <p className="mt-1 break-words text-ink-soft">{detail}</p> : null}
                </li>
              );
            })}
          </ol>
        ) : <p className="text-sm text-ink-soft">Nenhuma ação registrada ainda.</p>}
      </section>
    </div>
  );
}
