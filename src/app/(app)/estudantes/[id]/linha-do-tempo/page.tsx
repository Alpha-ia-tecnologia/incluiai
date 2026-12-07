import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { brYmd, formatDate, formatMonth, monthKey } from "@/lib/dates";
import { plural } from "@/lib/format";
import { meetingSummary } from "@/lib/meetings-core";
import { comparesOverTime, monthlyCounts, sinceFirst } from "@/lib/series";
import { AEE_SESSION_STATUS, CONTEXTS, OBJECTIVE_STATUS, TIMELINE_TYPES, labelOf, toneOf, type Term } from "@/lib/scale";
import { stepsFor } from "@/lib/support-steps";
import { trendMessage } from "@/lib/support-trend";
import { listStudentEvidence } from "@/lib/dua/applications";
import { listAeeSessions } from "@/lib/aee-sessions";
import { OBSERVATION } from "@/lib/dua/domain";
import { PageHeader, Badge, EmptyState, SectionHeading } from "@/components/ui";
import { ColumnChart, CountChips } from "@/components/viz/charts";
import { DataBoard, DataCard } from "@/components/viz/cards";
import { SupportSteps, TrendChip } from "@/components/viz/support-steps";
import { withoutSupportCodes } from "@/lib/without-codes";
import { ObjectivesWithoutLessons } from "../objectives-without-lessons";
import {
  ClipboardList, FileText, HeartHandshake, Users, ArrowLeftRight,
  AlertTriangle, Trophy, Package, Layers, CalendarCheck, CalendarX, House, type LucideIcon,
} from "lucide-react";

const TYPE_ICON: Record<string, LucideIcon> = {
  avaliacao: ClipboardList, plano: FileText, atendimento: HeartHandshake, reuniao: Users, transferencia: ArrowLeftRight,
  alerta: AlertTriangle, conquista: Trophy, recurso: Package, familia: House,
  dua: Layers, aee_realizado: CalendarCheck, aee_falta: CalendarX, aee_cancelamento: CalendarX,
};
const OTHER: Term = { label: "Outro", tone: "neutral" };
const DUA_ENTRY: Term = { label: "Atividade com DUA", tone: "info" };
const aeeEntry = (status: string): Term => ({ label: "Frequência do AEE", tone: toneOf(AEE_SESSION_STATUS, status) });

type Entry = { key: string; date: Date; type: string; term: Term; title: string; description: string | null; context?: Term; link?: { href: string; label: string; about?: string } };

const monthName = (date: Date) => {
  const text = formatMonth(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function groupByMonth(entries: ReadonlyArray<Entry>) {
  const groups: { key: string; label: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const { year, month } = brYmd(entry.date);
    const key = monthKey(year, month);
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, label: monthName(entry.date), entries: [entry] });
  }
  return groups;
}

export const metadata: Metadata = { title: "Evolução" };

export default async function TimelinePage({ params }: { params: Promise<{ id: string }> }) {
  const prisma = await db();
  const { id } = await params;
  const { user, can } = await requireStudentPage(id, "Evolução");
  const [events, evidences, sessions, objectives, lessons, meetings] = await Promise.all([
    prisma.timelineEvent.findMany({
      where: { studentId: id },
      orderBy: { date: "desc" },
    }),
    can.edit ? listStudentEvidence(user, id) : [],
    can.edit ? listAeeSessions(user, id).then((result) => result.sessions) : [],
    prisma.objective.findMany({
      where: { plan: { studentId: id, status: "ativo" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, action: true, targetSupport: true, status: true },
    }),
    prisma.diaryEntry.findMany({
      where: { studentId: id, objective: { plan: { status: "ativo" } } },
      select: { id: true, date: true, supportLevel: true, participation: true, objectiveId: true },
    }),
    prisma.meeting.findMany({ where: { studentId: id }, orderBy: { date: "desc" } }),
  ]);
  const supportByObjective = objectives
    .map((objective) => ({ objective, data: stepsFor(objective, lessons) }))
    .filter(({ objective, data }) => objective.status === "ativo" || data.total > 0)
    .sort((a, b) => Number(b.objective.status === "ativo") - Number(a.objective.status === "ativo"));

  const entries: Entry[] = [
    ...events.map((e) => ({ key: e.id, date: e.date, type: e.type, term: TIMELINE_TYPES[e.type] ?? OTHER, title: withoutSupportCodes(e.title), description: e.description ? withoutSupportCodes(e.description) : null })),
    ...evidences.map((evidence) => ({
      key: `dua-${evidence.id}`,
      date: evidence.date,
      type: "dua",
      term: DUA_ENTRY,
      title: `${DUA_ENTRY.label}: ${evidence.planningTitle}`,
      description: `${labelOf(OBSERVATION, evidence.observation)} · versão ${evidence.versionNumber} · registrado por ${evidence.authorName}`,
      context: CONTEXTS[evidence.context],
      link: evidence.canOpenPlanning ? { href: `/planejamento/${evidence.planningId}/aplicacao`, label: "Abrir a atividade", about: evidence.planningTitle } : undefined,
    })),
    ...sessions.map((session) => ({
      key: `aee-${session.id}`,
      date: session.date,
      type: `aee_${session.status}`,
      term: aeeEntry(session.status),
      title: `Atendimento do AEE: ${labelOf(AEE_SESSION_STATUS, session.status)}`,
      description: [session.reason ? `Motivo: ${session.reason}` : "", `registrado por ${session.authorName}`].filter(Boolean).join(" · "),
    })),
    ...meetings.map((meeting) => ({
      key: `reuniao-${meeting.id}`,
      date: meeting.date,
      type: "reuniao",
      term: TIMELINE_TYPES.reuniao,
      title: "Reunião",
      description: withoutSupportCodes(meetingSummary(meeting)),
      link: can.edit ? { href: `/estudantes/${id}/reunioes`, label: "Ver a reunião" } : undefined,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const withLessons = supportByObjective.filter(({ data }) => data.total > 0);
  const waiting = supportByObjective.filter(({ data }) => data.total === 0);
  const months = monthlyCounts(entries.map((entry) => entry.date), 12);
  const lastYear = months.reduce((sum, month) => sum + month.value, 0);
  // O gráfico começa no primeiro mês com evento; com um mês só, não há o que comparar.
  const charted = comparesOverTime(months) ? sinceFirst(months) : [];
  const groups = groupByMonth(entries);
  const byType = new Map<string, number>();
  for (const entry of entries) {
    const label = entry.term.label;
    byType.set(label, (byType.get(label) ?? 0) + 1);
  }
  const typeCounts = [...byType].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

  return (
    <>
      <PageHeader level={2} title="Evolução" />
      {supportByObjective.length ? (
        <section aria-labelledby="apoio-por-objetivo" className="mb-8 max-w-3xl">
          <SectionHeading id="apoio-por-objetivo">Apoio em cada objetivo</SectionHeading>
          {withLessons.length ? <DataBoard>
            {withLessons.map(({ objective, data }) => (
              <section key={objective.id} id={`objetivo-${objective.id}`} aria-labelledby={`objetivo-${objective.id}-titulo`} className="dash-card min-w-0 scroll-mt-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                  <h3 id={`objetivo-${objective.id}-titulo`} className="min-w-0 text-base font-medium tracking-tight text-ink first-letter:uppercase">{objective.action}</h3>
                  <span className="flex flex-wrap gap-1.5">
                    {objective.status !== "ativo" ? <Badge tone={toneOf(OBJECTIVE_STATUS, objective.status)}>{labelOf(OBJECTIVE_STATUS, objective.status)}</Badge> : null}
                    <TrendChip reading={data.trend} />
                  </span>
                </div>
                <SupportSteps data={data} size="full" name={objective.action} />
                <p className="mt-3 text-sm text-ink-soft">{trendMessage(data.trend, data.total)}</p>
              </section>
            ))}
          </DataBoard> : null}
          <ObjectivesWithoutLessons
            studentId={id}
            anchors
            objectives={waiting.map(({ objective }) => ({ id: objective.id, text: objective.action, targetSupport: objective.targetSupport }))}
            className={withLessons.length ? "mt-5" : ""}
          />
        </section>
      ) : null}
      {entries.length === 0 ? (
        <EmptyState title="O histórico começa aqui" hint="Planos, atendimentos e conquistas aparecem aqui." />
      ) : (
        <section aria-labelledby="historico" className="max-w-3xl">
          <SectionHeading id="historico">Histórico</SectionHeading>
          <DataBoard className="mb-8">
            <DataCard title="Eventos por mês" hint={`${lastYear ? plural(lastYear, "evento", "eventos") : "Nenhum evento"} nos últimos 12 meses · ${entries.length} no total.`}>
              {charted.length ? <ColumnChart rows={charted} label={`Eventos por mês, desde ${charted[0].title}`} /> : null}
              <div className={charted.length ? "mt-4" : ""}>
                <h4 className="mb-2 text-sm font-medium text-ink-soft">Por tipo, em todo o histórico</h4>
                <CountChips items={typeCounts} tone="neutral" unit="" />
              </div>
            </DataCard>
          </DataBoard>
          <div className="space-y-8">
            {groups.map((group) => (
              <section key={group.key} aria-labelledby={`mes-${group.key}`}>
                <h3 id={`mes-${group.key}`} className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-medium text-ink">{group.label}</span>
                  <span className="text-sm text-ink-soft">{plural(group.entries.length, "evento", "eventos")}</span>
                </h3>
                <ol className="relative ml-3 space-y-6 border-l-2 border-line pl-8">
                  {group.entries.map((e) => {
                    const Icon = TYPE_ICON[e.type] ?? HeartHandshake;
                    return (
                      <li key={e.key} className="relative">
                        <span className="absolute -left-[45px] flex size-7 items-center justify-center rounded-full border border-line bg-paper-raised text-brand-strong">
                          <Icon size={14} aria-hidden />
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink-soft">{formatDate(e.date)}</span>
                          <Badge tone={e.term.tone}>{e.term.label}</Badge>
                          {e.context ? <Badge tone={e.context.tone}>{e.context.label}</Badge> : null}
                        </div>
                        <h4 className="mt-1 font-medium text-ink">{e.title}</h4>
                        {e.description ? <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{e.description}</p> : null}
                        {e.link ? (
                          <Link href={e.link.href} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline underline-offset-4">
                            {e.link.label}{e.link.about ? <span className="sr-only">: {e.link.about}</span> : null}
                          </Link>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

