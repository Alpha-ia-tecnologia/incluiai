import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ChevronDown, Eye, EyeOff, FileText } from "lucide-react";
import { createIntersectorReport } from "@/actions/intersector";
import { recordView, summarySeenByTeam } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { studentConsent } from "@/lib/consent";
import { formatDate } from "@/lib/dates";
import { readList, firstName as firstNameOf } from "@/lib/format";
import { guidanceRequests, studentGuidance, therapistGoals } from "@/lib/guidance";
import { TRIAL_LABEL, TRIAL_STATUS, trialOutcome, trialText, trialsOf } from "@/lib/guidance-core";
import { redirectToLogin } from "@/lib/login-redirect";
import { db } from "@/lib/prisma";
import { can } from "@/lib/roles";
import { CHANNELS } from "@/lib/scale";
import { param, type SearchParams } from "@/lib/search-params";
import { loadJourney, recordJourneyMark } from "@/lib/user-journey";
import { withoutCodes } from "@/lib/without-codes";
import { GuidanceDetails } from "@/components/guidance-details";
import { GuidanceForm } from "@/components/guidance-form";
import { JourneyProgress, JourneyWelcome } from "@/components/journey-ui";
import { Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";
import { StatusPill } from "@/components/viz/charts";
import { Timeline } from "@/components/viz/timeline";

export const metadata: Metadata = { title: "Orientações para a escola" };

const TITLE = "Orientações para a escola";

export default async function TherapistPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!can(user.role, "intersectorReports") || !user.studentIds.length) redirect("/");
  const asked = param(query.estudante);
  const studentId = asked && user.studentIds.includes(asked) ? asked : user.studentIds[0];
  await recordJourneyMark(user.id, "terapeuta_inicio");
  const [journey, linked, consent] = await Promise.all([
    loadJourney(user),
    user.studentIds.length > 1 ? prisma.student.findMany({ where: { id: { in: user.studentIds } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    studentConsent(studentId),
  ]);
  const switcher = <StudentSwitcher students={linked} current={studentId} />;
  if (!consent.therapistLink) {
    return (
      <>
        <PageHeader title={TITLE} />
        {journey.welcoming ? <JourneyWelcome journey={journey} /> : null}
        {switcher}
        <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card>
            <SectionTitle>Aguardando a autorização da família</SectionTitle>
            <p className="text-sm leading-relaxed text-ink-soft">Quando a família autorizar a conexão com a escola, você verá o perfil funcional e poderá enviar orientações.</p>
          </Card>
          <Sight goals={false} />
        </div>
      </>
    );
  }

  const [student, reports, requests, goals] = await Promise.all([
    prisma.student.findUniqueOrThrow({ where: { id: studentId }, include: { profile: true } }),
    studentGuidance(studentId),
    guidanceRequests(studentId),
    therapistGoals(studentId),
    recordView(user, studentId, consent.therapistGoals ? "Perfil funcional e objetivos do plano" : "Perfil funcional"),
  ]);
  const seenAt = await Promise.all(reports.map((report, index) => summarySeenByTeam(student.id, report.createdAt, index > 0 ? reports[index - 1].createdAt : null)));
  const open = requests.filter((request) => !request.answeredAt);
  const [last] = reports;
  const p = student.profile;
  const interests = readList(p?.interests ?? null).map(withoutCodes);
  const firstName = firstNameOf(student.name);

  return (
    <>
      <PageHeader title={TITLE} lede={`${firstName}, ${student.gradeYear}`} />
      {journey.welcoming ? <JourneyWelcome journey={journey} /> : null}
      {switcher}

      {open.length ? (
        <section aria-labelledby="pedidos-titulo" id="pedidos" className="mb-5 max-w-6xl scroll-mt-24 rounded-2xl bg-sky-soft p-5">
          <h2 id="pedidos-titulo" className="text-base font-semibold text-ink">{open.length === 1 ? "A escola pediu uma orientação" : `A escola pediu ${open.length} orientações`}</h2>
          <ul className="mt-2 grid gap-3">
            {open.map((request) => (
              <li key={request.id} className="min-w-0">
                <p className="whitespace-pre-line break-words text-base leading-relaxed text-ink">{request.text}</p>
                <p className="text-sm text-ink-soft">{request.authorName}, {formatDate(request.createdAt)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="min-w-0 scroll-mt-24" id="novo-relatorio">
          <SectionTitle>{open.length ? "Responder à escola" : "Nova orientação"}</SectionTitle>
          <GuidanceForm
            key={student.id}
            action={createIntersectorReport.bind(null, student.id)}
            last={last ? { date: formatDate(last.createdAt), values: { communication: last.communication, accessResources: last.accessResources, positioning: last.positioning ?? "", facilitators: last.facilitators, strategiesToTry: last.strategiesToTry, schoolGuidance: last.schoolGuidance, sharedGoals: last.sharedGoals } } : null}
          />
        </Card>

        <div className="grid min-w-0 gap-5">
          <Card>
            <SectionTitle>{firstName}</SectionTitle>
            {p ? (
              <dl className="grid gap-2.5 text-sm">
                <div><dt className="text-ink-soft">Comunicação</dt><dd className="text-ink">{CHANNELS[p.expressiveChannel] ?? p.expressiveChannel}</dd></div>
                {interests.length ? <div><dt className="text-ink-soft">Interesses</dt><dd className="text-ink">{interests.join(", ")}</dd></div> : null}
              </dl>
            ) : <p className="text-sm text-ink-soft">A escola ainda não preencheu o perfil funcional.</p>}
            {goals.length ? (
              <section aria-labelledby="objetivos-titulo" id="objetivos" className="mt-4 scroll-mt-24 border-t border-line pt-4">
                <h3 id="objetivos-titulo" className="text-sm font-medium text-ink">Objetivos do plano</h3>
                <ul className="mt-2 grid gap-3">
                  {goals.map((goal) => (
                    <li key={goal.id} className="min-w-0 text-sm">
                      <p className="text-ink-soft">{goal.area}</p>
                      <p className="leading-relaxed text-ink">{goal.text}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </Card>
          <Sight goals={consent.therapistGoals} />
        </div>
      </div>

      <section aria-label="Orientações enviadas" id="relatorios" className="mt-8 max-w-6xl scroll-mt-24">
        <SectionTitle>Orientações enviadas</SectionTitle>
        {reports.length === 0 ? (
          <p className="text-sm text-ink-soft">Nenhuma orientação enviada.</p>
        ) : (
          <Card className="min-w-0">
            <Timeline
              label="Orientações enviadas, da mais recente para a mais antiga"
              items={reports.map((report, index) => {
                // Quem marcou o que testou também leu, mesmo sem outra visita no intervalo.
                const seen = seenAt[index] ?? report.trials.map((trial) => trial.at).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
                return {
                  key: report.id,
                  date: formatDate(report.createdAt),
                  badge: seen ? <><StatusPill tone="good"><Check size={12} aria-hidden /> Visto pela escola</StatusPill><span className="text-sm text-ink-soft">em {formatDate(seen)}</span></>
                    : index === 0 ? <StatusBadge kind="todo">Aguardando a escola abrir</StatusBadge>
                      : <><StatusPill tone="neutral">Sem visualização</StatusPill><span className="text-sm text-ink-soft">uma orientação mais nova a substituiu</span></>,
                  marker: seen ? <Check size={16} strokeWidth={3} /> : <FileText size={16} />,
                  markerClassName: seen ? "bg-signal-lime text-ink-strong" : "border-2 border-dashed border-line bg-paper-raised text-ink-soft",
                  title: `Orientação de ${report.authorName}`,
                  body: (
                    <>
                      <SchoolAnswer report={report} />
                      <details className="group">
                        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden">
                          Ver a orientação <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                        </summary>
                        <GuidanceDetails report={report} />
                      </details>
                    </>
                  ),
                };
              })}
            />
          </Card>
        )}
      </section>
      {journey.welcoming ? null : <div className="mt-8 max-w-6xl"><JourneyProgress journey={journey} layout="strip" /></div>}
    </>
  );
}

/** O que a escola contou de cada orientação. */
function SchoolAnswer({ report }: { report: Parameters<typeof trialsOf>[0] & { trials: { item: string; outcome: string }[] } }) {
  const rows = trialsOf(report, report.trials);
  const tried = rows.filter((row) => row.trial);
  if (!tried.length) return null;
  return (
    <div data-retorno className="mb-3 mt-1 rounded-xl bg-surface-muted px-3 py-2.5">
      <p className="text-sm font-medium text-ink">Na escola: {trialText(rows)}</p>
      <ul className="mt-1.5 grid gap-1.5">
        {tried.map(({ item, trial }) => {
          const outcome = trialOutcome(trial!.outcome);
          return outcome ? <li key={item} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink"><StatusBadge kind={TRIAL_STATUS[outcome]}>{TRIAL_LABEL[outcome]}</StatusBadge><span className="min-w-0">{item}</span></li> : null;
        })}
      </ul>
    </div>
  );
}

function Sight({ goals }: { goals: boolean }) {
  const seen = ["Como o estudante se comunica e o que interessa a ele", ...(goals ? ["Os objetivos do plano"] : []), "As orientações que você enviou e o que a escola testou"];
  const unseen = ["Notas, diário e documentos da escola", ...(goals ? [] : ["Os objetivos do plano (a família pode autorizar)"])];
  return (
    <Card id="o-que-voce-ve" className="scroll-mt-24">
      <div className="grid gap-4">
        <SightList icon={<Eye size={16} aria-hidden className="text-brand-strong" />} title="O que você vê" items={seen} />
        <SightList icon={<EyeOff size={16} aria-hidden className="text-ink-soft" />} title="O que você não vê" items={unseen} />
      </div>
      <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed text-ink-soft">Os registros clínicos ficam no sistema de saúde.</p>
    </Card>
  );
}

function SightList({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) {
  return (
    <section>
      <h2 className="flex items-center gap-2 text-sm font-medium text-ink">{icon} {title}</h2>
      <ul className="mt-1.5 grid list-disc gap-1 pl-6 text-sm leading-snug text-ink marker:text-ink-soft">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}

function StudentSwitcher({ students, current }: { students: { id: string; name: string }[]; current: string }) {
  if (students.length < 2) return null;
  return (
    <nav aria-label="Estudantes acompanhados" className="mb-6 flex min-w-0 flex-wrap items-center gap-2">
      <p className="text-sm font-medium text-ink">Estudante:</p>
      {students.map((student) => (
        <Link
          key={student.id}
          href={`/terapeuta?estudante=${student.id}`}
          aria-current={student.id === current ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm transition-colors ${student.id === current ? "bg-brand font-medium text-white" : "bg-surface-muted text-ink-soft hover:bg-line hover:text-ink"}`}
        >
          {firstNameOf(student.name)}
        </Link>
      ))}
    </nav>
  );
}
