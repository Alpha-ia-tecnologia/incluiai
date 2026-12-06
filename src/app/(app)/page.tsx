import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PENDING_CARD_COOKIE, cardPath } from "@/lib/student-card";
import { CARD_TOKEN_PATTERN } from "@/lib/student-card-core";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { Assurances } from "@/components/explain";
import { HomeNews, HomePending } from "@/components/work-queue";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { landingFor } from "@/lib/policy";
import { can, isLinkedRole } from "@/lib/roles";
import { loadWorkQueue } from "@/lib/work-queue";
import { homeQueue, parseQueueFilter } from "@/lib/work-queue-core";
import { loadJourney, recordJourneyMark } from "@/lib/user-journey";
import { JourneyFirstSteps, JourneyWelcome } from "@/components/journey-ui";
import { firstName } from "@/lib/format";
import { CALENDAR_THEMES, relativeLabel, upcomingEvents } from "@/lib/commemorative-dates";
import { MONTH_SHORT, brYmd, formatWeekdayDate, monthKey } from "@/lib/dates";
import { param, type SearchParams } from "@/lib/search-params";
import { AREA_ICONS, PART_ICONS } from "@/components/icons";
import { Eye, FileLock2, Plus } from "lucide-react";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Início" };

export default async function SchoolDashboard({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  const pendingCard = (await cookies()).get(PENDING_CARD_COOKIE)?.value;
  if (pendingCard && CARD_TOKEN_PATTERN.test(pendingCard)) redirect(cardPath(pendingCard));
  if (isLinkedRole(user.role) && !user.studentIds.length) {
    return <><h1 className="mb-6 font-display text-3xl font-bold tracking-tight">Boas-vindas, {firstName(user.name)}</h1><EmptyState character="care" title="Seu acesso ainda precisa ser vinculado a um estudante" hint="Peça à equipe da escola para conferir seu cadastro. Depois disso, o acompanhamento aparecerá aqui." action={<Link className="task-action" href="/ajuda">Consultar a ajuda</Link>} /></>;
  }
  if (landingFor(user) !== "/") redirect(landingFor(user));
  const prisma = await db();
  // A primeira visita ao Início marca o primeiro dia: as boas-vindas ficam só nele.
  await recordJourneyMark(user.id, "inicio");
  const [journey, { queue, students }, school] = await Promise.all([
    loadJourney(user),
    loadWorkQueue(user),
    user.schoolId ? prisma.school.findUnique({ where: { id: user.schoolId }, select: { name: true } }) : null,
  ]);
  const now = new Date();
  const today = brYmd(now);
  const upcomingDates = upcomingEvents(today).slice(0, 3);
  // Coordenação, gestão e Secretaria: acompanhar a escola ou a rede (DESIGN.md, Início).
  const managing = can(user.role, "management");
  const nominal = can(user.role, "seeNames");
  const filter = parseQueueFilter(param(query.pendencias));
  const home = homeQueue(queue, filter);
  const welcoming = journey.welcoming;
  const actions = managing ? (
    <>
      <ButtonLink href="/estudantes?acao=acompanhar" variant="quiet" icon={AREA_ICONS.estudantes}>Consultar um estudante</ButtonLink>
      <ButtonLink href="/painel" icon={AREA_ICONS.painel} className="max-sm:order-first">{user.schoolId ? "Acompanhar a escola" : "Acompanhar a rede"}</ButtonLink>
    </>
  ) : (
    <>
      <ButtonLink href="/estudantes?acao=preparar" variant="quiet" icon={PART_ICONS.atividade}>Preparar atividade</ButtonLink>
      <ButtonLink href="/estudantes?acao=registrar" icon={PART_ICONS.registro} className="max-sm:order-first">Registrar aula</ButtonLink>
    </>
  );

  return (
    <>
      <PageHeader title="Início" lede={`${formatWeekdayDate(now)} · ${school?.name ?? "Toda a rede"}`} actions={actions}>
        {nominal ? null : <Assurances label="Acesso à ficha de um estudante" items={[{ icon: FileLock2, text: "Ficha só com motivo registrado" }, { icon: Eye, text: "A família vê quem acessou" }]} />}
      </PageHeader>
      {/* As boas-vindas ocupam a largura toda: na coluna principal, deixavam a lateral curta ao lado de uma coluna longa. */}
      {welcoming ? <JourneyWelcome journey={journey} hero /> : null}
      <div className="dashboard-grid">
        <div className="grid min-w-0 content-start gap-5">
          {nominal && students === 0 ? (
            <EmptyState icon={AREA_ICONS.estudantes} title="Nenhum estudante cadastrado" hint="O cadastro permite reunir informações, preparar o plano de ensino e acompanhar as aulas." action={<Link href="/estudantes/novo" className="task-action"><Plus size={18} aria-hidden /> Cadastrar primeiro estudante</Link>} />
          ) : (
            <>
              <HomePending rows={home.pending} total={home.total} filter={filter} filters={home.filters} />
              <HomeNews rows={home.news} />
            </>
          )}
        </div>

        <aside className="dashboard-side" aria-label="Próximas datas e primeiros passos">
          <section aria-labelledby="dates-title" className="@container rounded-2xl border border-line bg-paper-raised p-5">
            <h2 id="dates-title" className="mb-3 text-base font-medium text-ink">Próximas datas</h2>
            {upcomingDates.length ? <ul className="-mx-2 grid @min-[36rem]:grid-cols-3">{upcomingDates.map((event) => (
              <li key={event.key}><Link href={`/calendario?mes=${monthKey(event.start.year, event.start.month)}#evento-${event.key}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-muted">
                <span className={`flex w-11 shrink-0 flex-col items-center rounded-lg py-1.5 ${CALENDAR_THEMES[event.entry.theme].chip}`}><span className="text-base font-medium leading-none">{event.start.day}</span><span className="text-xs">{MONTH_SHORT[event.start.month - 1]}</span></span>
                <span className="min-w-0"><span className="block text-sm font-medium leading-snug text-ink">{event.entry.title}</span><span className="mt-0.5 block text-sm text-ink-soft">{relativeLabel(event, today)}</span></span>
              </Link></li>
            ))}</ul> : <p className="text-sm leading-relaxed text-ink-soft">Nenhuma data comemorativa nas próximas semanas.</p>}
            <Link href="/calendario" className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-action-ink hover:underline"><AREA_ICONS.calendario size={16} aria-hidden /> Abrir calendário inclusivo</Link>
          </section>
          {welcoming ? null : <JourneyFirstSteps journey={journey} />}
        </aside>
      </div>
    </>
  );
}
