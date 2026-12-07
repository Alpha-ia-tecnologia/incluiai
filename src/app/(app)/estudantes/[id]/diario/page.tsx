import type { Metadata } from "next";
import Link from "next/link";
import { recentCheckIn } from "@/lib/notifications";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { createDiaryEntry } from "@/actions/diary";
import { firstName, readList } from "@/lib/format";
import { formatDate, formatDateShort } from "@/lib/dates";
import { PARTICIPATION, CRITERION_MET, shortOf, supportInfo } from "@/lib/scale";
import { roleLabel } from "@/lib/roles";
import { comparesOverTime, sinceFirst, weeklyCounts } from "@/lib/series";
import { goalNote, stepsByObjective } from "@/lib/support-steps";
import { PageHeader, Card, SectionHeading, SectionTitle, Badge, EmptyState } from "@/components/ui";
import { buttonCls, linkCls } from "@/components/form-styles";
import { ACTION_ICONS, PART_ICONS } from "@/components/icons";
import { ColumnChart } from "@/components/viz/charts";
import { DataBoard, DataCard, StatTile } from "@/components/viz/cards";
import { CriterionBar, ParticipationDonut } from "@/components/viz/student-viz";
import { StepColumns, SupportSteps, TrendChip } from "@/components/viz/support-steps";
import { DiaryForm } from "@/components/diary-form";
import { ChevronDown } from "lucide-react";
import { accountAuthorRole, canChangeLesson, defaultObjectiveId, lastLessonTips, lessonDays, objectiveLabels } from "@/lib/lesson-log";
import { diaryEditHref, param, readDiaryNotice } from "@/lib/search-params";
import { CreatedNotice } from "@/components/created-notice";

export const metadata: Metadata = { title: "Registro" };

export default async function DiaryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ activityId?: string | string[]; objetivo?: string | string[]; aviso?: string | string[]; registro?: string | string[] }> }) {
  const prisma = await db();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { user, student } = await requireStudentPage(id, "Registrar aula (histórico)", { tab: "diario" });
  const [entries, objectives, acceptedActivities] = await Promise.all([
    prisma.diaryEntry.findMany({
      where: { studentId: id },
      include: { objective: true, activity: true },
      orderBy: { date: "desc" },
    }),
    prisma.objective.findMany({
      where: { plan: { studentId: id, status: "ativo" }, status: "ativo" },
      select: { id: true, action: true, condition: true, criterion: true, dimension: true, targetSupport: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.activity.findMany({
      where: { studentId: id, status: "aceita" },
      select: { id: true, title: true, objectiveId: true },
    }),
  ]);

  const selectedActivity = acceptedActivities.find((activity) => activity.id === param(query.activityId));
  const initialObjectiveId = defaultObjectiveId(objectives, entries, [param(query.objetivo), selectedActivity?.objectiveId]);
  const labels = objectiveLabels(objectives, student.name);
  const objectiveOptions = objectives.map((objective) => ({ id: objective.id, label: labels.get(objective.id) ?? objective.action, criterion: objective.criterion }));
  const create = createDiaryEntry.bind(null, id);
  const tips = Object.fromEntries(lastLessonTips(entries));

  const supportGroups = stepsByObjective(entries);
  const weeks = weeklyCounts(entries.map((entry) => entry.date), 8);
  const recentRecords = weeks.reduce((sum, week) => sum + week.value, 0);
  // O gráfico começa na primeira semana com registro; com uma semana só, não há o que comparar.
  const charted = comparesOverTime(weeks) ? sinceFirst(weeks) : [];
  const checkIn = await recentCheckIn(id);
  // Depois de corrigir, o aviso fica no registro; depois de excluir, no alto do histórico.
  const notice = readDiaryNotice(query);
  const now = new Date();

  return (
    <>
      <PageHeader level={2}
        title="Registrar aula ou atendimento"
        actions={entries.length > 0 ? <a href="#historico-registros" className={buttonCls("quiet")}><ACTION_ICONS.historico size={16} aria-hidden /> Ver registros anteriores</a> : undefined}
      />

      {checkIn ? (
        <Card className="mb-6 max-w-3xl bg-sky-soft/60">
          <SectionTitle>Da família, nesta semana</SectionTitle>
          <p className="text-sm leading-relaxed text-ink">{readList(checkIn.answers).join(", ") || "Sem opções marcadas."}{checkIn.note ? ` "${checkIn.note}"` : ""}</p>
          <p className="mt-1 text-sm text-ink-soft">Respondido por {checkIn.authorName} em {formatDate(checkIn.createdAt)}. <Link href={`/estudantes/${id}/familia#contou`} className={linkCls}>Responder à família</Link></p>
        </Card>
      ) : null}

      <Card className="mb-8 max-w-3xl">
        <SectionTitle>Novo registro</SectionTitle>
        <DiaryForm saveAction={create} studentId={id} studentName={firstName(student.name)} objectives={objectiveOptions} activities={acceptedActivities} initialActivityId={selectedActivity?.id ?? ""} initialObjectiveId={initialObjectiveId} accountRole={accountAuthorRole(user.role)} viewerRole={user.role} tips={tips} days={lessonDays()} />
      </Card>

      <section id="historico-registros" className="max-w-3xl scroll-mt-6" aria-labelledby="history-title">
        <SectionHeading id="history-title">Registros anteriores</SectionHeading>
        {notice?.notice === "excluido" ? <CreatedNotice className="mb-4">Registro excluído.</CreatedNotice> : null}
        {entries.length > 0 ? (
          <DataBoard className="mb-5 sm:grid-cols-2">
            <DataCard
              title="Evolução do apoio"
              hint={supportGroups.length > 1 ? "Um quadro por objetivo." : undefined}
              className="sm:col-span-2"
            >
              <div className="space-y-6">
                {supportGroups.map((group) => (
                  <div key={group.key} className="min-w-0">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="min-w-0 text-sm text-ink first-letter:uppercase">{group.name ?? "Sem objetivo do plano"}</h4>
                      <TrendChip reading={group.data.trend} />
                    </div>
                    <SupportSteps data={group.data} size="regular" name={group.name ?? "Sem objetivo do plano"} />
                  </div>
                ))}
              </div>
            </DataCard>
            <DataCard title="Participação">
              <ParticipationDonut id="diario-participacao" entries={entries} size={112} />
            </DataCard>
            <DataCard title="Resultado esperado">
              <CriterionBar entries={entries} />
            </DataCard>
            <div className="grid min-w-0 sm:col-span-2">
              <StatTile
                label="Registros nas últimas 8 semanas"
                value={recentRecords}
                hint={`${entries.length} no total · último em ${formatDate(entries[0].date)}.`}
                chart={charted.length ? <ColumnChart compact rows={charted} label={`Registros de aula por semana, desde a ${charted[0].title.toLowerCase()}`} /> : undefined}
              />
            </div>
          </DataBoard>
        ) : null}
        {entries.length === 0 ? (
          <EmptyState icon={PART_ICONS.registro} title="Nenhum registro ainda" hint="Ele aparece neste espaço depois de salvo." />
        ) : (
          // Uma linha por aula (data, objetivo e apoio), que abre o resto: a lista não vira páginas de mil pixels.
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper-raised">
            {entries.map((entry) => {
              const fixed = notice?.notice === "corrigido" && notice.entry === entry.id;
              return (
                <li key={entry.id}>
                  <details id={`registro-${entry.id}`} data-registro open={fixed || undefined} className="group scroll-mt-24">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-surface-muted focus-visible:outline-offset-[-3px]! [&::-webkit-details-marker]:hidden">
                      {/* O degrau desta aula: o mesmo quadrado do quadro "Evolução do apoio", na altura do nível. */}
                      <StepColumns columns={[{ key: entry.id, level: entry.supportLevel, participation: entry.participation }]} target={entry.objective?.targetSupport ?? null} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <h3 className="text-sm font-semibold text-ink">{formatDate(entry.date)}</h3>
                          <span className="text-sm text-ink-soft">
                            {roleLabel(entry.authorRole)}
                            {entry.editedAt ? <> · corrigido em {formatDateShort(entry.editedAt)}</> : null}
                          </span>
                        </span>
                        {entry.objective ? <span className="block truncate text-sm text-ink"><span className="sr-only">Objetivo: </span>{entry.objective.action}</span> : null}
                        <span data-apoio className="block text-sm text-ink-soft">
                          Apoio: {supportInfo(entry.supportLevel).label}{entry.objective ? ` · ${goalNote(entry.supportLevel, entry.objective.targetSupport)}` : ""}
                        </span>
                      </span>
                      <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-soft group-open:rotate-180 motion-safe:transition-transform" />
                    </summary>
                    <div className="px-4 pb-4">
                      {fixed ? <CreatedNotice className="mb-3">Registro corrigido.</CreatedNotice> : null}
                      {entry.activity ? <p className="text-sm text-ink"><span className="font-medium">Atividade: </span>{entry.activity.title}</p> : null}
                      {/* Um registro sozinho não cruza limite: a cor de situação fica com a tendência. */}
                      <div className="mt-2 flex flex-wrap items-center gap-2 first:mt-0">
                        <Badge tone="neutral">Participação: {shortOf(PARTICIPATION, entry.participation)}</Badge>
                        <Badge tone="neutral">Resultado esperado: {shortOf(CRITERION_MET, entry.criterionMet)}</Badge>
                      </div>
                      <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink">
                        {entry.note ? <p><span className="font-medium">O que aconteceu: </span>{entry.note}</p> : null}
                        {entry.whatWorked ? <p><span className="font-medium">O que ajudou: </span>{entry.whatWorked}</p> : null}
                        {entry.recommendation ? <p><span className="font-medium">Próximo encontro: </span>{entry.recommendation}</p> : null}
                      </div>
                      {/* Só quem registrou, por alguns dias: o registro é do autor, e o rastro fica no histórico de acessos. */}
                      {canChangeLesson(entry, user.id, now) ? (
                        <p className="mt-3">
                          <Link href={diaryEditHref(id, entry.id)} className={`${buttonCls("quiet", "sm")} max-sm:min-h-11`}>
                            <ACTION_ICONS.editar size={16} aria-hidden /> Corrigir<span className="sr-only"> o registro de {formatDate(entry.date)}</span>
                          </Link>
                        </p>
                      ) : null}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}