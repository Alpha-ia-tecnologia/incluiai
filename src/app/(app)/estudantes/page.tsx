import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { studentScopeWhere } from "@/lib/policy";
import { can, isAccountManager } from "@/lib/roles";
import { STEP, getStudentNextStep, journeyFacts, type StudentNextStep } from "@/lib/student-journey";
import { listPage, readShown } from "@/lib/list-page";
import { recentLessons } from "@/lib/recent-lessons";
import { PREPARED_ACTIVITY_STATUSES } from "@/lib/scale";
import { SITUATION_FILTERS, STAGE_FILTERS, compareSituation, journeyStage, nextActions, studentSituation, type StudentSituation } from "@/lib/student-situation";
import { focusObjective, stepsFor, type SupportStepsData } from "@/lib/support-steps";
import { trendLabel } from "@/lib/support-trend";
import { lessonLogHref } from "@/lib/lesson-log";
import { classKeyOf, classSheetHref } from "@/lib/class-lessons";
import { formatDateShort } from "@/lib/dates";
import { plural } from "@/lib/format";
import { generateBatchForClass } from "@/actions/activities";
import { ChoiceField } from "@/components/choice-field";
import { ActionForm } from "@/components/action-form";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { MoreMenu } from "@/components/more-menu";
import { LESSON_TOPIC_OPTIONS } from "@/lib/form-options";
import { Avatar, PageHeader, ButtonLink, EmptyState, Segmented, StatusBadge } from "@/components/ui";
import { SupportSteps } from "@/components/viz/support-steps";
import { buttonCls, inputBoxCls, menuItemCls } from "@/components/form-styles";
import { ACTION_ICONS, AREA_ICONS, PART_ICONS } from "@/components/icons";
import { StepTrack } from "./step-track";
import { LessonPicker } from "./lesson-picker";
import { ArrowRight, ArrowUpDown, LayoutGrid, List, Sprout, Users, X } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { CreatedNotice } from "@/components/created-notice";
import { missingFields } from "@/lib/enrollment";
import type { Metadata } from "next";
import { param, readActivitiesBatch, type SearchParams } from "@/lib/search-params";
import { redirectToLogin } from "@/lib/login-redirect";

const normalized = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();

const STEP_ICONS: Record<number, (typeof PART_ICONS)[keyof typeof PART_ICONS]> = {
  [STEP.estudo]: PART_ICONS.estudoDeCaso,
  [STEP.plano]: PART_ICONS.plano,
  [STEP.perfil]: PART_ICONS.comoAprende,
  [STEP.atividade]: PART_ICONS.atividade,
  [STEP.registro]: PART_ICONS.registro,
};

type RowAction = { href: string; label: string; icon: (typeof PART_ICONS)[keyof typeof PART_ICONS] };

// Vindo de uma ação do Início, a tela é a escolha do estudante para ela: o título e o caminho dizem qual.
const ACTION_TITLES: Record<string, string> = { registrar: "Registrar aula", preparar: "Preparar atividade", acompanhar: "Consultar um estudante" };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  return { title: ACTION_TITLES[param((await searchParams).acao)] ?? "Estudantes" };
}

export default async function StudentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const params = await searchParams;
  const query = param(params.q).trim();
  const selectedClass = param(params.turma);
  const stageFilter = STAGE_FILTERS.some((item) => item.value === param(params.etapa)) ? param(params.etapa) : "";
  const situationFilter = SITUATION_FILTERS.some((item) => item.value === param(params.situacao)) ? param(params.situacao) : "";
  const view = param(params.vista) === "cartoes" ? "cartoes" : "lista";
  const order = param(params.ordem) === "nome" ? "nome" : "situacao";
  const requestedAction = param(params.acao);
  const action = ["registrar", "preparar", "acompanhar"].includes(requestedAction) ? requestedAction : "";
  const lote = readActivitiesBatch(params);
  const transferred = param(params.aviso) === "transferido";
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "pedagogical")) redirect("/");
  // De todos, só o que identifica; o que cada um tem (plano, aulas, atividades) vem depois, de quem aparece.
  const allStudents = await prisma.student.findMany({
    where: studentScopeWhere(user),
    select: { id: true, name: true, gradeYear: true, className: true, shift: true, guardianName: true, schoolId: true, status: true, avatarHue: true, school: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  // Quem já saiu (transferido ou encerrado) só aparece na busca pelo nome ou no filtro Encerrados.
  const active = allStudents.filter((student) => student.status === "ativo");
  const closed = allStudents.length - active.length;
  const showClosed = requestedAction !== "registrar" && (Boolean(query) || situationFilter === "inativo");
  const classes = Array.from(
    new Map(active.map((student) => [`${student.schoolId}|${student.className}`, { key: `${student.schoolId}|${student.className}`, className: student.className, school: student.school.name }])).values()
  ).sort((a, b) => a.className.localeCompare(b.className, "pt-BR"));
  const schools = new Set(active.map((student) => student.school.name));
  // Registrar a aula da turma de uma vez: turmas com 2 estudantes ativos ou mais.
  const activeByClass = new Map<string, number>();
  for (const student of active) activeByClass.set(classKeyOf(student), (activeByClass.get(classKeyOf(student)) ?? 0) + 1);
  const sheetClasses = can(user.role, "editRecord") ? classes.filter((item) => (activeByClass.get(item.key) ?? 0) >= 2) : [];
  const nominal = can(user.role, "seeNames");
  const incomplete = can(user.role, "management") && can(user.role, "editRecord") ? active.filter((student) => missingFields(student).length).length : 0;
  const searching = query.length >= 3;
  const registering = action === "registrar";
  const students = (showClosed ? allStudents : active).filter((student) =>
    (!query || normalized(student.name).includes(normalized(query))) &&
    (!selectedClass || `${student.schoolId}|${student.className}` === selectedClass)
  );
  const candidates = nominal || searching ? students : [];

  // Situação e degraus de cada estudante: poucas consultas para a lista toda.
  const ids = candidates.map((student) => student.id);
  const detailed = registering ? [] : ids;
  const [plans, lessons, studies, profiles, prepared] = detailed.length
    ? await Promise.all([
      prisma.plan.findMany({
        where: { studentId: { in: detailed }, status: "ativo" },
        orderBy: { createdAt: "desc" },
        select: { studentId: true, status: true, reviewDate: true, createdAt: true, objectives: { where: { status: "ativo" }, orderBy: { createdAt: "asc" }, select: { id: true, action: true, targetSupport: true, status: true } } },
      }).then((rows) => Map.groupBy(rows, (plan) => plan.studentId)),
      recentLessons(detailed),
      prisma.caseStudy.findMany({ where: { studentId: { in: detailed } }, select: { studentId: true, status: true } }).then((rows) => new Map(rows.map((row) => [row.studentId, row]))),
      prisma.functionalProfile.findMany({ where: { studentId: { in: detailed } }, select: { studentId: true } }).then((rows) => new Set(rows.map((row) => row.studentId))),
      prisma.activity.groupBy({ by: ["studentId"], where: { studentId: { in: detailed }, status: { in: PREPARED_ACTIVITY_STATUSES } } }).then((rows) => new Set(rows.map((row) => row.studentId))),
    ])
    : [new Map<string, never[]>(), new Map<string, never[]>(), new Map<string, never>(), new Set<string>(), new Set<string>()];
  const now = new Date();
  const rows = candidates.map((student) => {
    const studentPlans = plans.get(student.id) ?? [];
    const studentEntries = lessons.get(student.id) ?? [];
    const facts = {
      id: student.id,
      ...journeyFacts({
        caseStudy: studies.get(student.id) ?? null,
        profile: profiles.has(student.id) || null,
        plans: studentPlans,
        activities: prepared.has(student.id) ? [{ status: PREPARED_ACTIVITY_STATUSES[0] }] : [],
        diaryEntries: studentEntries,
      }),
    };
    const next = getStudentNextStep(facts);
    const objectives = studentPlans.flatMap((plan) => plan.objectives);
    const focus = focusObjective(objectives, studentEntries);
    const steps: { name: string; data: SupportStepsData } | null = focus ? { name: focus.action, data: { ...stepsFor(focus, studentEntries), total: studentEntries.find((entry) => entry.objectiveId === focus.id)?.total ?? 0 } } : null;
    const trends = objectives.map((objective) => ({ objectiveId: objective.id, trend: stepsFor(objective, studentEntries).trend.trend }));
    const situation = studentSituation({ status: student.status, facts, next, plans: studentPlans, entries: studentEntries, trends, now });
    const lastRecord = studentEntries.reduce<Date | null>((last, entry) => (!last || entry.date > last ? entry.date : last), null);
    // A ação da linha é o passo mais urgente, o mesmo botão principal da ficha.
    const [first] = nextActions({ facts, next, plans: studentPlans, entries: studentEntries, now });
    return { student, facts, next, first, stage: journeyStage(facts, next), situation, steps: steps?.data.lessons.length ? steps : null, lastRecord };
  });
  const stageCounts = new Map(STAGE_FILTERS.map((item) => [item.value, rows.filter((row) => row.stage.key === item.value).length]));
  const situationCounts = new Map(SITUATION_FILTERS.map((item) => [item.value as string, item.value === "inativo" ? closed : rows.filter((row) => row.situation.group === item.value).length]));
  const situationOptions = SITUATION_FILTERS.filter((item) => item.value !== "inativo" || closed > 0);
  const listed = rows
    .filter((row) => (!stageFilter || row.stage.key === stageFilter) && (!situationFilter || row.situation.group === situationFilter))
    .sort((a, b) => (order === "nome" ? 0 : compareSituation(a.situation, b.situation)) || a.student.name.localeCompare(b.student.name, "pt-BR"));
  const page = listPage(listed.length, readShown(param(params.mostrar)));
  const visible = listed.slice(0, page.shown);

  const lastRecords = registering && candidates.length
    ? new Map((await prisma.diaryEntry.groupBy({ by: ["studentId"], where: { studentId: { in: visible.map((row) => row.student.id) } }, _max: { date: true } })).map((row) => [row.studentId, row._max.date]))
    : new Map<string, Date | null>();

  const current = { q: query, turma: selectedClass, etapa: stageFilter, situacao: situationFilter, vista: view === "cartoes" ? view : "", ordem: order === "nome" ? order : "", acao: action };
  const hrefWith = (changes: Partial<typeof current>) => {
    const next = new URLSearchParams(Object.entries({ ...current, ...changes }).filter(([, value]) => value));
    const text = next.toString();
    return text ? `/estudantes?${text}` : "/estudantes";
  };
  const chips = [
    query ? { key: "q", label: `Nome: ${query}`, href: hrefWith({ q: "" }) } : null,
    selectedClass ? { key: "turma", label: `Turma: ${classes.find((item) => item.key === selectedClass)?.className ?? "selecionada"}`, href: hrefWith({ turma: "" }) } : null,
    stageFilter ? { key: "etapa", label: `Etapa: ${STAGE_FILTERS.find((item) => item.value === stageFilter)?.label}`, href: hrefWith({ etapa: "" }) } : null,
    situationFilter ? { key: "situacao", label: `Situação: ${SITUATION_FILTERS.find((item) => item.value === situationFilter)?.label ?? ""}`, href: hrefWith({ situacao: "" }) } : null,
  ].filter((chip) => chip !== null);
  const resetHref = hrefWith({ q: "", turma: "", etapa: "", situacao: "" });
  const moreHref = page.more ? `${hrefWith({})}${hrefWith({}).includes("?") ? "&" : "?"}mostrar=${page.more.next}` : null;

  const title = registering ? "Para quem você quer registrar a aula?" : action === "preparar" ? "Para quem vamos preparar uma atividade?" : action === "acompanhar" ? "Quem você quer acompanhar?" : "Estudantes";
  const scope = schools.size === 1 ? [...schools][0] : schools.size > 1 ? `${schools.size} escolas` : "";
  // O total de estudantes aparece uma vez: no cabeçalho da lista, quando ela é a de quem acompanha.
  const totalInHeader = !registering && !action && nominal && active.length > 0;
  const lede = registering ? undefined
    : action ? "Procure pelo nome ou escolha uma turma. Depois, escolha o estudante para continuar."
    : totalInHeader ? [plural(active.length, "estudante", "estudantes"), scope].filter(Boolean).join(" · ")
    : "Encontre um estudante pelo nome para abrir a ficha.";
  const canEdit = can(user.role, "editRecord");
  const canDossier = can(user.role, "dossier");
  // Abaixo dos filtros, só a contagem que o filtro mudou e a ordem.
  const listCount = page.more ? `Mostrando ${page.shown} de ${plural(listed.length, "estudante", "estudantes")}`
    : listed.length !== candidates.length ? `${listed.length} de ${candidates.length} estudantes`
    : totalInHeader && listed.length === active.length && !showClosed ? ""
    : plural(listed.length, "estudante", "estudantes");
  const listOrder = listed.length > 1 && nominal ? (order === "situacao" ? "mais urgentes primeiro" : "em ordem alfabética") : "";
  const listStatus = [listCount, listOrder].filter(Boolean).join(" · ").replace(/^./, (letter) => letter.toUpperCase());

  const rowAction = ({ id: studentId, status }: { id: string; status: string }, next: StudentNextStep, first: StudentNextStep): RowAction => {
    const base = `/estudantes/${studentId}`;
    if (status !== "ativo" || !nominal || !canEdit || action === "acompanhar") return { href: base, label: "Ver acompanhamento", icon: PART_ICONS.resumo };
    if (action === "preparar" && next.step >= STEP.atividade) return { href: `${base}/atividades`, label: "Preparar atividade", icon: PART_ICONS.atividade };
    return { href: first.href, label: first.short, icon: STEP_ICONS[first.step] ?? PART_ICONS.resumo };
  };
  const rowMenu = (id: string, name: string, main: RowAction, size: "sm" | "md" = "sm") => {
    if (!nominal) return null;
    const base = `/estudantes/${id}`;
    const items = [
      { href: base, label: "Ver acompanhamento", icon: PART_ICONS.resumo },
      { href: `${base}/ppi`, label: "Abrir o plano", icon: PART_ICONS.plano },
      canEdit ? { href: lessonLogHref(id), label: "Registrar aula", icon: PART_ICONS.registro } : null,
      { href: `${base}/linha-do-tempo`, label: "Linha do tempo", icon: PART_ICONS.linhaDoTempo },
      canDossier ? { href: `${base}/dossie`, label: "Dossiê", icon: AREA_ICONS.dossie } : null,
    ].filter((item) => item !== null && item.href !== main.href);
    return (
      <MoreMenu label={`Mais ações: ${name}`} variant="ghost" size={size}>
        {items.map((item) => item && <Link key={item.href} href={item.href} className={menuItemCls}><item.icon size={16} aria-hidden /> {item.label}</Link>)}
      </MoreMenu>
    );
  };
  const meta = (student: (typeof allStudents)[number]) => [student.gradeYear, student.className, schools.size > 1 ? student.school.name : ""].filter(Boolean).join(" · ");
  const avatar = (student: (typeof allStudents)[number]) => <Avatar name={student.name} hue={student.avatarHue} />;
  const situationCell = (situation: StudentSituation, lastRecord: Date | null) => (
    <span className="flex min-w-0 flex-col items-start gap-1">
      <StatusBadge kind={situation.kind} wrap>{situation.label}</StatusBadge>
      <span className="text-xs text-ink-soft">{lastRecord ? `Último registro em ${formatDateShort(lastRecord)}` : "Nenhum registro ainda"}</span>
    </span>
  );
  // Os degraus pequenos não têm rótulo: a tendência vai em palavras embaixo, sem cor (a cor fica na Situação).
  const stepsCell = (steps: (typeof rows)[number]["steps"]) => steps
    ? (
      <span className="inline-flex flex-col items-start gap-1">
        <SupportSteps data={steps.data} size="mini" name={steps.name} />
        <span className="text-xs text-ink-soft">{trendLabel(steps.data.trend)}</span>
      </span>
    )
    : <span className="text-sm text-ink-soft"><span aria-hidden>—</span><span className="sr-only">Sem aulas registradas</span></span>;
  const sortHeader = (by: "nome" | "situacao", children: string) => (
    <Link href={hrefWith({ ordem: by === "nome" ? "nome" : "" })} scroll={false} className="-my-2 inline-flex min-h-9 items-center gap-1 rounded-md hover:text-ink">
      {children}<ArrowUpDown size={13} aria-hidden className={order === by ? "text-ink" : ""} />
      <span className="sr-only">{order === by ? " (ordem atual)" : `: ordenar por ${by === "nome" ? "nome" : "situação"}`}</span>
    </Link>
  );
  // Quem não vê nomes na rotina (Secretaria) não vê etapa nem situação: cartões simples.
  const showTable = view === "lista" && nominal;
  const ImportIcon = ACTION_ICONS.importar;
  const NewIcon = ACTION_ICONS.criar;

  return (
    <>
      {action ? <BackLink href="/estudantes">Estudantes</BackLink> : null}
      <PageHeader
        title={title}
        crumb={action ? ACTION_TITLES[action] : undefined}
        lede={lede}
        actions={registering || action ? undefined : (
          <>
            {isAccountManager(user.role) ? <ButtonLink href="/estudantes/importar" variant="quiet" icon={ImportIcon}>Importar planilha</ButtonLink> : null}
            <ButtonLink href="/estudantes/novo" icon={NewIcon}>Novo estudante</ButtonLink>
          </>
        )}
      />

      {lote !== null ? <div role="status" className="mb-6 flex items-start gap-3 rounded-2xl bg-green-soft p-5 text-sm leading-relaxed"><Sprout size={20} className="sprout-mark shrink-0 text-green" aria-hidden /><p>{lote} estudante(s) receberam sugestões de atividade. Abra as atividades de cada estudante para avaliar o que será aplicado.</p></div> : null}

      {transferred ? <CreatedNotice className="mb-6">Transferência feita. A escola nova já vê a ficha, com todo o histórico.</CreatedNotice> : null}
      {!action && canEdit && active.length ? (
        <p className="mb-2 flex flex-wrap gap-x-5 text-sm text-ink">
          {incomplete ? <Link href="/estudantes/completar" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-action-ink underline underline-offset-4">{plural(incomplete, "cadastro a completar", "cadastros a completar")} <ArrowRight size={15} aria-hidden /></Link> : null}
          <Link href="/estudantes/fechamento" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-action-ink underline underline-offset-4">Fechamento do período <ArrowRight size={15} aria-hidden /></Link>
        </p>
      ) : null}

      {allStudents.length ? (
        <>
          <AutoFilterForm label="Filtrar estudantes" className="mb-3 flex min-w-0 flex-wrap items-end gap-2">
              {action ? <input type="hidden" name="acao" value={action} /> : null}
              {view === "cartoes" ? <input type="hidden" name="vista" value={view} /> : null}
              {order === "nome" ? <input type="hidden" name="ordem" value={order} /> : null}
              <div className="relative min-w-0 grow basis-full sm:basis-56 sm:max-w-72">
                <label htmlFor="student-search" className="sr-only">Buscar pelo nome</label>
                <ACTION_ICONS.buscar size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
                <input id="student-search" name="q" type="search" defaultValue={query} placeholder={nominal ? "Buscar pelo nome" : "Digite ao menos 3 letras do nome"} autoComplete="off" className={`${inputBoxCls} w-full pl-10`} />
              </div>
              <div className="min-w-0 grow basis-36 sm:w-44 sm:grow-0 sm:basis-auto">
                <label htmlFor="student-class" className="sr-only">Turma</label>
                <select id="student-class" name="turma" defaultValue={selectedClass} className={`${inputBoxCls} w-full`}>
                  <option value="">Todas as turmas</option>
                  {classes.map((item) => <option key={item.key} value={item.key}>{item.className}{schools.size > 1 ? ` — ${item.school}` : ""}</option>)}
                </select>
              </div>
              {nominal && !registering ? (
                <>
                  <div className="min-w-0 grow basis-36 sm:w-44 sm:grow-0 sm:basis-auto">
                    <label htmlFor="student-stage" className="sr-only">Etapa</label>
                    <select id="student-stage" name="etapa" defaultValue={stageFilter} className={`${inputBoxCls} w-full`}>
                      <option value="">Todas as etapas</option>
                      {STAGE_FILTERS.map((item) => <option key={item.value} value={item.value}>{item.label} ({stageCounts.get(item.value) ?? 0})</option>)}
                    </select>
                  </div>
                  <div className="min-w-0 grow basis-36 sm:w-48 sm:grow-0 sm:basis-auto">
                    <label htmlFor="student-situation" className="sr-only">Situação</label>
                    <select id="student-situation" name="situacao" defaultValue={situationFilter} className={`${inputBoxCls} w-full`}>
                      <option value="">Todas as situações</option>
                      {situationOptions.map((item) => <option key={item.value} value={item.value}>{item.label} ({situationCounts.get(item.value) ?? 0})</option>)}
                    </select>
                  </div>
                </>
              ) : null}
              <button type="submit" className="sr-only">Buscar</button>
          </AutoFilterForm>
          {(nominal || searching) && !registering ? (
            <div className="mb-3 flex items-center gap-4">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <p role="status" className="mr-1 text-sm text-ink-soft">{listStatus}</p>
                {chips.map((chip) => (
                  <Link key={chip.key} href={chip.href} scroll={false} className="filter-chip">
                    {chip.label}<X size={14} aria-hidden /><span className="sr-only">: tirar este filtro</span>
                  </Link>
                ))}
                {chips.length ? <Link href={resetHref} scroll={false} className={buttonCls("ghost", "sm")}><X size={14} aria-hidden /> Limpar filtros</Link> : null}
              </div>
              {nominal && listed.length ? (
                <Segmented
                  label="Ver como"
                  className="shrink-0 max-xl:hidden"
                  items={[
                    { href: hrefWith({ vista: "" }), label: "Lista", icon: List, current: view === "lista" },
                    { href: hrefWith({ vista: "cartoes" }), label: "Cartões", icon: LayoutGrid, current: view === "cartoes" },
                  ]}
                />
              ) : null}
            </div>
          ) : null}
          {!nominal && !searching ? (
            <p role="status" className="mb-6 rounded-2xl bg-surface-muted px-5 py-4 text-sm leading-relaxed text-ink-soft">
              A Secretaria acompanha a rede pelos números do <Link href="/painel" className="font-medium text-action-ink underline underline-offset-4">Painel</Link>. Para abrir a ficha de um estudante, digite pelo menos 3 letras do nome: ao abrir, você informa o motivo, que fica registrado e a família vê.
            </p>
          ) : null}

          {registering && sheetClasses.length ? (
            selectedClass ? (
              sheetClasses.filter((item) => item.key === selectedClass).map((item) => (
                <Link key={item.key} href={classSheetHref(item.key)} data-aula-turma className="group mb-3 flex min-h-16 items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft/50 px-4 py-3 hover:bg-brand-soft sm:px-5">
                  <Users size={20} aria-hidden className="shrink-0 text-brand-strong" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium text-ink">Registrar a aula da turma</span>
                    <span className="mt-0.5 block text-sm text-ink-soft">{item.className} · {activeByClass.get(item.key)} estudantes, de uma vez</span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="shrink-0 text-brand-strong transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                </Link>
              ))
            ) : (
              <nav aria-label="A turma inteira de uma vez" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                <span>A turma inteira de uma vez:</span>
                {sheetClasses.map((item) => (
                  <Link key={item.key} href={classSheetHref(item.key)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper-raised px-3.5 py-2 font-medium text-brand-strong hover:border-brand/50">
                    <Users size={14} aria-hidden /> {item.className}{schools.size > 1 ? ` — ${item.school}` : ""}
                  </Link>
                ))}
              </nav>
            )
          ) : null}
          {listed.length && registering ? <LessonPicker students={visible.map((row) => row.student)} lastRecords={lastRecords} /> : listed.length ? (
            <>
              {showTable ? (
                <table className="data-table max-xl:hidden">
                  <caption className="sr-only">Estudantes, {order === "nome" ? "em ordem alfabética" : "os mais urgentes primeiro"}</caption>
                  <colgroup><col className="w-[25%]" /><col className="w-[13%]" /><col className="w-[12%]" /><col className="w-[21%]" /><col /></colgroup>
                  <thead>
                    <tr>
                      <th scope="col" aria-sort={order === "nome" ? "ascending" : undefined}>{sortHeader("nome", "Estudante")}</th>
                      <th scope="col">Etapa</th>
                      <th scope="col">Apoio nas aulas</th>
                      <th scope="col" aria-sort={order === "situacao" ? "ascending" : undefined}>{sortHeader("situacao", "Situação")}</th>
                      <th scope="col"><span className="sr-only">Ações</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ student, next, first, stage, situation, steps, lastRecord }) => {
                      const main = rowAction(student, next, first);
                      return (
                        <tr key={student.id}>
                          <td>
                            <span className="flex min-w-0 items-center gap-3">
                              {avatar(student)}
                              <span className="min-w-0">
                                <Link href={`/estudantes/${student.id}`} data-student-link className="block truncate font-medium text-ink hover:text-action-ink hover:underline">{student.name}</Link>
                                <span className="block truncate text-xs text-ink-soft">{meta(student)}</span>
                              </span>
                            </span>
                          </td>
                          <td>{nominal ? <StepTrack stage={stage} /> : null}</td>
                          <td>{nominal ? stepsCell(steps) : null}</td>
                          <td>{nominal ? situationCell(situation, lastRecord) : null}</td>
                          <td>
                            <span className="flex items-center justify-end gap-1">
                              <ButtonLink href={main.href} variant="quiet" size="sm" icon={main.icon} className="whitespace-nowrap">{main.label}</ButtonLink>
                              {rowMenu(student.id, student.name, main)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}
              <ul className={`grid gap-3 sm:grid-cols-2 2xl:grid-cols-3 ${showTable ? "xl:hidden" : ""}`}>
                {visible.map(({ student, next, first, stage, situation, steps, lastRecord }) => {
                  const main = rowAction(student, next, first);
                  return (
                    <li key={student.id}>
                      <article className="flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-line bg-paper-raised p-4">
                        <div className="flex items-start gap-3">
                          {avatar(student)}
                          <div className="min-w-0 flex-1">
                            <h2 className="text-base font-medium leading-snug"><Link href={`/estudantes/${student.id}`} data-student-link className="text-ink hover:text-action-ink hover:underline">{student.name}</Link></h2>
                            <p className="mt-0.5 text-xs text-ink-soft">{meta(student)}</p>
                          </div>
                          {rowMenu(student.id, student.name, main, "md")}
                        </div>
                        {nominal ? (
                          <>
                            <div className="flex items-end justify-between gap-3"><StepTrack stage={stage} />{steps ? stepsCell(steps) : null}</div>
                            {situationCell(situation, lastRecord)}
                          </>
                        ) : null}
                        <ButtonLink href={main.href} variant="secondary" size="sm" icon={main.icon} className="mt-auto self-start">{main.label}</ButtonLink>
                      </article>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : !nominal && !searching ? null : <EmptyState title="Nenhum estudante encontrado" hint="Confira o nome digitado ou tire algum filtro para ver mais estudantes." action={<ButtonLink href={resetHref} variant="quiet" icon={X}>Limpar filtros</ButtonLink>} />}
        </>
      ) : <EmptyState icon={AREA_ICONS.estudantes} title="Cadastre o primeiro estudante" hint="Comece com nome, escola e turma. Depois, você poderá completar as informações de aprendizagem." action={<ButtonLink href="/estudantes/novo" icon={NewIcon}>Cadastrar primeiro estudante</ButtonLink>} />}

      {moreHref && page.more ? (
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-ink-soft">
          <span>{page.shown} de {plural(listed.length, "estudante", "estudantes")}</span>
          <Link href={moreHref} scroll={false} className={buttonCls("quiet")}>Mostrar mais {page.more.count}</Link>
        </p>
      ) : null}

      {nominal && classes.length && !registering && !action ? (
        <details className="mt-10 rounded-2xl border border-line bg-paper-raised">
          <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-5 text-base font-medium sm:px-6"><AREA_ICONS.planejamento size={18} aria-hidden className="text-ink-soft" /> Preparar atividades para uma turma inteira</summary>
          <div className="px-5 pb-6 sm:px-6">
            <h2 id="planejar-turma" className="sr-only">Planejamento da turma</h2>
            <p className="mb-5 max-w-2xl text-sm leading-relaxed text-ink-soft">Use esta opção quando já tiver preenchido como os estudantes aprendem e definido seus objetivos no plano de ensino. Serão criadas 3 sugestões por estudante com perfil e objetivo ativo; você analisa cada uma antes de aplicar.</p>
            <ActionForm action={generateBatchForClass} className="grid gap-4 sm:grid-cols-2 [&>[role=alert]]:col-span-full">
              <div className="min-w-0"><label htmlFor="batch-class" className="mb-2 block text-sm font-medium">Turma (obrigatório)</label><select id="batch-class" name="turma" required defaultValue="" className={`${inputBoxCls} w-full`}><option value="" disabled>Escolha a turma</option>{classes.map((item) => <option key={item.key} value={item.key}>{item.className} — {item.school}</option>)}</select></div>
              <ChoiceField name="lessonTopic" label="Conteúdo da aula (opcional)" options={LESSON_TOPIC_OPTIONS} placeholder="Escolha um conteúdo (opcional)" otherPlaceholder="Ex.: sistema solar" labelClassName="mb-2 block text-sm font-medium" inputClassName={`${inputBoxCls} w-full`} />
              <div className="sm:col-span-2"><button type="submit" className={buttonCls("primary")}><AREA_ICONS.planejamento size={18} aria-hidden /> Criar sugestões para a turma</button></div>
            </ActionForm>
          </div>
        </details>
      ) : null}
    </>
  );
}
