import type { Metadata } from "next";
import { requireStudentPage } from "@/lib/page-context";
import { listAeeSessions } from "@/lib/aee-sessions";
import { AEE_SESSION_STATUS, AEE_SESSION_STATUSES, labelOf, toneOf } from "@/lib/scale";
import { brDay, formatDate } from "@/lib/dates";
import { Badge, Card, EmptyState, PageHeader, SectionHeading, SectionTitle } from "@/components/ui";
import { AeeSessionForm } from "@/components/aee-session-form";
import { StackedColumns, Swatch, TONE_COLOR } from "@/components/viz/charts";
import { DataBoard, DataCard, RingTile } from "@/components/viz/cards";
import { comparesOverTime, percentOf, sessionsByMonth, sinceFirst } from "@/lib/series";
import { Assurances, HowToRead } from "@/components/explain";
import { MessageSquareText, NotebookPen } from "lucide-react";

export const metadata: Metadata = { title: "Atendimentos AEE" };

export default async function AeeSessionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, can } = await requireStudentPage(id, "Atendimentos AEE", { tab: "atendimentos-aee" });
  const { sessions, summary } = await listAeeSessions(user, id);
  const canRecord = can.recordAee;
  const total = AEE_SESSION_STATUSES.reduce((sum, status) => sum + summary[status], 0);
  const series = AEE_SESSION_STATUSES.map((status) => ({ key: status, label: AEE_SESSION_STATUS[status].label, color: TONE_COLOR[AEE_SESSION_STATUS[status].tone] }));
  // O gráfico começa no primeiro mês com atendimento; com um mês só, não há o que comparar.
  const lastMonths = sessionsByMonth(sessions, 6);
  const charted = comparesOverTime(lastMonths) ? sinceFirst(lastMonths) : [];
  const months = charted.map((month) => ({ label: month.label, title: month.title, counts: Object.fromEntries(AEE_SESSION_STATUSES.map((status) => [status, month[status]])) }));
  const onlyMonth = charted.length ? null : lastMonths.find((month) => month.value > 0) ?? null;

  return (
    <>
      <PageHeader level={2} title="Atendimentos AEE" />

      <div className="grid min-w-0 max-w-3xl gap-6">
        <Card className="min-w-0 bg-sky-soft/60">
          <SectionTitle>Frequência não é aprendizagem</SectionTitle>
          <p className="mb-3 text-sm leading-relaxed text-ink">O registro mostra que o encontro aconteceu, não o que o estudante aprendeu.</p>
          <Assurances
            label="Como a frequência é registrada"
            items={[
              { icon: MessageSquareText, text: "Falta e cancelamento com motivo" },
              { icon: NotebookPen, text: "Aprendizagem: evidências e diário" },
            ]}
          />
        </Card>

        <section aria-labelledby="aee-resumo" className="min-w-0">
          <SectionHeading id="aee-resumo" className="mb-3">Resumo</SectionHeading>
          <DataBoard className="md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <RingTile
              id="aee-frequencia"
              pct={percentOf(summary.realizado, total)}
              label="Atendimentos realizados"
              value={total ? `${summary.realizado} de ${total}` : "Sem base"}
              color={TONE_COLOR[AEE_SESSION_STATUS.realizado.tone]}
              hint={total ? "Entre os atendimentos registrados." : "Ainda não há atendimento registrado para calcular."}
            >
              <dl className="grid gap-1.5 border-t border-line pt-3 text-sm">
                {AEE_SESSION_STATUSES.map((status) => (
                  <div key={status} className="flex min-w-0 items-center gap-2">
                    <Swatch color={TONE_COLOR[AEE_SESSION_STATUS[status].tone]} />
                    <dt className="min-w-0 flex-1 text-ink">{AEE_SESSION_STATUS[status].label}</dt>
                    <dd className="font-medium tabular-nums text-ink">{summary[status]}</dd>
                  </div>
                ))}
              </dl>
            </RingTile>
            <DataCard title="Atendimentos por mês" hint={charted.length ? `Desde ${charted[0].title}` : "Últimos 6 meses"}>
              {charted.length ? (
                <>
                  <StackedColumns rows={months} series={series} label={`Atendimentos AEE por mês e por situação, desde ${charted[0].title}`} />
                  <HowToRead className="mt-2">Cada coluna separa o mês por situação. O número acima da coluna é o total do mês.</HowToRead>
                </>
              ) : (
                <p className="text-sm leading-relaxed text-ink-soft">
                  {onlyMonth ? `${onlyMonth.value === 1 ? "O atendimento registrado" : `Os ${onlyMonth.value} atendimentos registrados`} nos últimos 6 meses ${onlyMonth.value === 1 ? "foi" : "foram"} em ${onlyMonth.title}.` : "Nenhum atendimento registrado nos últimos 6 meses."}
                </p>
              )}
            </DataCard>
          </DataBoard>
          <p className="mt-2 text-sm text-ink-soft">Contagem dos registros listados abaixo.</p>
        </section>

        {canRecord ? (
          <Card className="min-w-0">
            <SectionTitle>Registrar atendimento</SectionTitle>
            <AeeSessionForm studentId={id} today={brDay()} />
          </Card>
        ) : (
          <p className="text-sm text-ink-soft">A frequência do AEE é registrada pelo professor do AEE ou pela coordenação.</p>
        )}

        <section aria-labelledby="aee-registros" className="min-w-0">
          <SectionHeading id="aee-registros">Registros</SectionHeading>
          {sessions.length ? (
            <ul className="grid min-w-0 gap-3">
              {sessions.map((session) => {
                return (
                  <li key={session.id} className="min-w-0">
                    <Card className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-ink">{formatDate(session.date)}</h3>
                        <Badge tone={toneOf(AEE_SESSION_STATUS, session.status)}>{labelOf(AEE_SESSION_STATUS, session.status)}</Badge>
                      </div>
                      {session.reason ? <p className="mt-2 break-words text-sm text-ink"><span className="font-medium">Motivo: </span>{session.reason}</p> : null}
                      {session.note ? <p className="mt-2 whitespace-pre-line break-words text-sm text-ink-soft"><span className="font-medium text-ink">Observação: </span>{session.note}</p> : null}
                      <p className="mt-2 text-sm text-ink-soft">Registrado por {session.authorName}</p>
                    </Card>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Nenhum atendimento registrado" hint={canRecord ? "Registre acima depois de cada atendimento previsto." : undefined} />
          )}
        </section>
      </div>
    </>
  );
}
