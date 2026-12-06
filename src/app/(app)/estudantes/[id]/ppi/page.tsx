import Link from "next/link";
import type { Metadata } from "next";
import { ConsentNote } from "@/components/consent-note";
import { db } from "@/lib/prisma";
import { createPlan, createObjective, markObjectiveStatus, reviewPlan, closePlan, updatePlanDocuments } from "@/actions/plan";
import { activatePlanDraft, discardPlanDraft, generatePlanDraft } from "@/actions/plan-ai";
import { addDays, brDay, formatDate, isPastDay } from "@/lib/dates";
import { SUPPORT_LEVELS, DIMENSIONS, OBJECTIVE_FOLLOWER, OBJECTIVE_STATUS, labelOf, supportInfo, toneOf } from "@/lib/scale";
import { plural } from "@/lib/format";
import { stepsFor } from "@/lib/support-steps";
import { trendMessage } from "@/lib/support-trend";
import { objectiveDeadline } from "@/lib/objective-deadline";
import { REVIEW_CHOICE, REVIEW_CHOICES, carriedObjectives, openObjectives, reviewChoiceOf, reviewField, reviewReading } from "@/lib/plan-review";
import { FollowedByField } from "@/components/followed-by-field";
import { ACTION_ICONS } from "@/components/icons";
import { buildObjectiveDescription } from "@/lib/objective";
import { withoutSupportCodes } from "@/lib/without-codes";
import { studentAI } from "@/lib/agents/capabilities";
import { CASE_STUDY_REQUIRED_MESSAGE, isCaseStudyConcluded, parseCaseStudy } from "@/lib/case-study";
import { PlanProposalSchema, type CaseAnalysis, type PlanProposal } from "@/lib/agents/schemas";
import type { TraceStep } from "@/lib/agents/types";
import { DEADLINE_WEEKS, INITIAL_SITUATION_OPTIONS } from "@/lib/form-options";
import { PAEE_ITEMS, PEI_ITEMS, PLAN_FIELD_LABEL, censusDifferences, mergeProposalDefaults, missingCount, missingPlanItems, planDefaultsFromCaseStudy, planDocumentsFromForm, type CensusDifference, type PlanDocuments, type PlanItem } from "@/lib/plan-documents";
import { censusMetaOf } from "@/lib/census";
import { PLAN_RULES } from "@/lib/federal-guidance";
import { FederalGuidance } from "@/components/federal-guidance";
import { PlanDocumentFields } from "@/components/plan-document-fields";
import { FormSteps, FormStepsMenu } from "@/components/form-steps";
import { DraftAutosave } from "@/components/draft-autosave";
import { DraftRestored } from "@/components/draft-restored";
import { discardFormDraft, saveFormDraft } from "@/actions/form-draft";
import { loadDraft } from "@/lib/form-drafts";
import { draftReader } from "@/lib/form-draft";
import { newPlanSteps, planDocumentSteps } from "@/lib/plan-steps";
import { changedSince } from "@/lib/audit";
import { PLAN_DOCUMENTS_DETAIL } from "@/lib/records";
import { PageHeader, Card, SectionHeading, SectionTitle, Badge, StatusBadge, SupportPill, AIDisclaimer } from "@/components/ui";
import { PillLink } from "@/components/pill-link";
import { PendingButton } from "@/components/pending-button";
import { CreatedNotice } from "@/components/created-notice";
import { objectiveAdjustHref, readAssessmentSuggestion, readPlanNotice, type PlanNotice, type SearchParams } from "@/lib/search-params";
import { objectiveFromItem } from "@/lib/assessment";
import { answersOf } from "@/lib/assessments";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { ChoiceField, MultiChoiceField } from "@/components/choice-field";
import { ObjectiveFields } from "@/components/objective-fields";
import { BnccTag } from "@/components/bncc-tag";
import { Archive, ArrowRight, CalendarCheck, CircleCheck, ClipboardList, Cog, FilePen, FilePlus, History, ListChecks, NotebookPen, Save, ScanSearch, ShieldCheck, Sparkles, Target, Trash2, TriangleAlert, UserCheck } from "lucide-react";
import { Assurances, HowToRead, Steps } from "@/components/explain";
import { requireStudentPage } from "@/lib/page-context";
import { teachingContext } from "@/lib/roles";
import { listStudentSupports } from "@/lib/dua/supports";
import { ReviewBadge } from "@/components/dua/badges";
import { onlyPart, percentOf } from "@/lib/series";
import { CLOSE_REASONS, reviewDeadline, reviewSummary, suggestedNextReview, type ReviewDeadline } from "@/lib/plan-lifecycle";
import { HatchedDonut, Legend, RingStat, segmentsOf } from "@/components/viz/charts";
import { DataBoard, DataCard } from "@/components/viz/cards";
import { SupportSteps, TrendChip } from "@/components/viz/support-steps";
import { ObjectiveStepBox } from "./objective-step-box";
import { objectiveStepBoxes } from "@/lib/step-records";
import { lastLessonTips, lessonLogHref, type LessonTip } from "@/lib/lesson-log";
import { BUTTON_CLS, choiceCls, hintCls, inputCls, labelCls, textareaCls } from "@/components/form-styles";


// Situação do prazo da revisão: no prazo em azul, perto ou hoje em âmbar, vencida em coral.
// "2 objetivos · No plano, todos ativos."
const STATUS_PLURAL: Record<string, string> = { ativo: "ativos", alcancado: "alcançados", em_revisao: "em revisão" };

const DEADLINE_BADGE: Record<ReviewDeadline["state"], { kind: "doing" | "soon" | "late"; text: string }> = {
  no_prazo: { kind: "doing", text: "No prazo" },
  em_breve: { kind: "soon", text: "Revisão próxima" },
  hoje: { kind: "soon", text: "Revisão hoje" },
  vencida: { kind: "late", text: "Revisão vencida" },
};

// O que acabou de ser feito, dito depois de salvar: o foco vai para o aviso, e o leitor de tela o lê.
const PLAN_NOTICE_TEXT: Record<PlanNotice, string> = {
  salvo: "Plano salvo.",
  objetivo: "Objetivo salvo no plano.",
  alcancado: "Objetivo marcado como alcançado.",
  revisao: "Objetivo marcado para revisão.",
  encerrado: "Plano encerrado. Ele continua em Planos anteriores.",
  descartada: "Proposta descartada.",
  ajustado: "Objetivo ajustado.",
  reativado: "Objetivo ativo de novo.",
  "degrau-subiu": "O degrau de trabalho subiu. As próximas atividades miram o degrau seguinte.",
  "degrau-desceu": "O degrau de trabalho desceu. As próximas atividades dão mais apoio.",
  "degrau-mantido": "Degrau mantido. A próxima proposta vem com 3 aulas novas.",
};

export const metadata: Metadata = { title: "Plano" };

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const { id } = await params;
  const query = await searchParams;
  const notice = readPlanNotice(query);
  const suggestionId = readAssessmentSuggestion(query);
  // O aviso de um objetivo fica nele; os do plano, no alto da página.
  const pageNotice = notice && !notice.objective ? <CreatedNotice className="mb-4 max-w-3xl">{PLAN_NOTICE_TEXT[notice.notice]}</CreatedNotice> : null;
  const { user: viewer, can } = await requireStudentPage(id, "Plano de ensino");
  const editable = can.edit;
  const plans = await prisma.plan.findMany({
    where: { studentId: id },
    include: { objectives: { orderBy: { createdAt: "asc" } }, reviews: { orderBy: { reviewedAt: "desc" } } },
    orderBy: { createdAt: "desc" },
  });
  const plan = plans.find((p) => p.status === "ativo");
  const pastPlans = plans.filter((p) => p.status === "encerrado");
  const overdue = plan && isPastDay(plan.reviewDate);

  if (!plan && !editable) {
    return (
      <>
        <PageHeader level={2} title="Plano de ensino (PAEE e PEI)" lede="Sem plano ativo no momento." />
        <PastPlans plans={pastPlans} />
      </>
    );
  }

  if (!plan) {
    const create = createPlan.bind(null, id);
    const [draft, student, typed] = await Promise.all([
      prisma.planDraft.findUnique({ where: { studentId: id } }),
      prisma.student.findUniqueOrThrow({ where: { id }, select: { name: true, profile: { select: { id: true } }, caseStudy: { select: { id: true, status: true, content: true } } } }),
      // O rascunho automático do plano novo; o de antes do último plano já não vale.
      loadDraft(viewer, id, "plano", plans[0]?.createdAt ?? null),
    ]);
    if (!isCaseStudyConcluded(student.caseStudy)) {
      return (
        <>
          <PageHeader level={2} title="Plano de ensino (PAEE e PEI)" />
          <Card className="max-w-3xl border-amber/20 bg-amber-soft/50">
            <SectionTitle>Primeiro, conclua o estudo de caso</SectionTitle>
            <p className="text-sm leading-relaxed text-ink" role="status">{CASE_STUDY_REQUIRED_MESSAGE}</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {student.caseStudy ? "O estudo de caso está em elaboração." : "O estudo de caso ainda não foi começado."} O Planejamento com DUA não depende dele.
            </p>
            <Link href={`/estudantes/${id}/estudo-de-caso`} className={`${BUTTON_CLS.primary} mt-4`}>
              {student.caseStudy ? "Continuar o estudo de caso" : "Começar o estudo de caso"} <ArrowRight size={16} aria-hidden />
            </Link>
          </Card>
        </>
      );
    }
    const hasData = Boolean(student.profile || student.caseStudy);
    const { text: aiOn, waitingConsent } = await studentAI(id);
    const consentMissing = waitingConsent.text;
    const generate = generatePlanDraft.bind(null, id);
    const caseDefaults = planDefaultsFromCaseStudy(parseCaseStudy(student.caseStudy?.content), teachingContext(viewer.role) === "aee" ? viewer.name : null);
    // O plano seguinte começa do anterior: os objetivos que ficaram abertos, com os mantidos já marcados.
    const carried = pastPlans[0] ? carriedObjectives(pastPlans[0].objectives) : [];
    // Com rascunho, o formulário volta como a pessoa deixou.
    const typedRead = typed ? draftReader(typed.fields) : null;
    const documents = typedRead ? planDocumentsFromForm(typedRead.get) : caseDefaults;
    const initialSituation = typedRead?.get("initialSituation") ?? "";
    const carryChosen = typedRead ? new Set(typedRead.getAll("carry")) : null;
    const carryChecked = (objective: (typeof carried)[number]) => (carryChosen ? carryChosen.has(objective.id) : objective.checked);
    const reviewDate = typedRead?.get("reviewDate") ?? "";
    const newSteps = newPlanSteps("novo", {
      initialSituation,
      carry: carried.length ? { chosen: carried.filter(carryChecked).length, total: carried.length } : null,
      reviewDate,
      documents,
    });
    const manualForm = (
      <div className="grid min-w-0 max-w-3xl gap-6 xl:max-w-none xl:grid-cols-[minmax(0,48rem)_15rem]">
        <FormSteps label="Partes do plano" title="Passos do plano" steps={newSteps} className="hidden self-start xl:sticky xl:top-[calc(var(--sticky-offset,0px)_+_16px)] xl:col-start-2 xl:row-start-1 xl:block" />
        <FormStepsMenu label="Partes do plano" title="Passos do plano" steps={newSteps} className="xl:hidden" />
        <Card className="min-w-0 xl:col-start-1 xl:row-start-1">
          <SectionTitle>{draft ? "Preencher o plano do zero" : "Comece o plano do estudante"}</SectionTitle>
          <p className={`${hintCls} mb-5`}>Campos com * são obrigatórios.</p>
          {typed ? <DraftRestored savedAt={typed.updatedAt} discard={discardFormDraft.bind(null, id, "plano", `/estudantes/${id}/ppi`)} /> : null}
          {/* Descartado, o rascunho some e o formulário recomeça do que a página propõe. */}
          <ActionForm key={typed ? "rascunho" : "proposto"} action={create}>
            <div className="space-y-6">
              <div id="novo-situacao" className="scroll-mt-6">
                <MultiChoiceField name="initialSituation" label="O que o estudante já consegue fazer? *" options={INITIAL_SITUATION_OPTIONS} defaultValue={initialSituation} required hint="Marque o que se aplica e use Outro para acrescentar." />
              </div>
              {carried.length ? (
                <fieldset id="novo-trazer" className="min-w-0 scroll-mt-6" aria-describedby="carry-hint">
                  <legend className={labelCls}>Trazer do plano anterior</legend>
                  <p id="carry-hint" className={hintCls}>Os objetivos que ficaram abertos. Os mantidos na revisão já vêm marcados; cada um recomeça do apoio da última aula.</p>
                  <div className="grid gap-2">
                    {carried.map((objective) => (
                      <label key={objective.id} className={`${choiceCls} items-start`}>
                        <input type="checkbox" name="carry" value={objective.id} defaultChecked={carryChecked(objective)} className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" />
                        <span className="min-w-0 leading-relaxed">{withoutSupportCodes(objective.description)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <PlanDocumentFields idPrefix="novo" defaults={documents} />
              <div id="novo-revisao" className="scroll-mt-6">
                <label htmlFor="reviewDate" className={labelCls}>Quando a equipe vai revisar este plano? *</label>
                <input id="reviewDate" name="reviewDate" type="date" required defaultValue={reviewDate} className={inputCls} />
              </div>
              <div className="save-bar flex flex-wrap items-center gap-3">
                <DraftAutosave save={saveFormDraft.bind(null, id, "plano")} savedAt={typed ? typed.updatedAt.toISOString() : null} />
                <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando o plano…"><Save size={16} aria-hidden /> Salvar plano e definir objetivos</PendingButton>
              </div>
            </div>
          </ActionForm>
        </Card>
      </div>
    );

    if (draft) {
      return (
        <>
          <PageHeader level={2} title="Plano de ensino (PAEE e PEI)" />
          {pageNotice}
          <FederalGuidance rules={PLAN_RULES} summary="Quem elabora o PAEE e o PEI" className="mb-6 max-w-3xl" />
          <div className="mb-6 grid max-w-3xl gap-3">
            <Steps
              label="Como ativar o plano"
              items={[
                { icon: FilePen, label: "Revise a proposta" },
                { icon: ListChecks, label: "Marque os objetivos" },
                { icon: CircleCheck, label: "Ative o plano" },
              ]}
            />
            <Assurances label="Antes de ativar" items={[{ icon: UserCheck, text: "Só vale depois que você ativar" }]} />
          </div>
          <ProposalReview
            studentId={id}
            studentName={student.name}
            proposal={PlanProposalSchema.parse(JSON.parse(draft.content))}
            analysis={draft.analysis ? (JSON.parse(draft.analysis) as CaseAnalysis) : null}
            trace={JSON.parse(draft.trace) as TraceStep[]}
            source={draft.source}
            createdBy={draft.createdBy}
            createdAt={draft.createdAt}
            aiOn={aiOn}
            documentDefaults={caseDefaults}
          />
          <details className="mt-6" open={Boolean(typed)}>
            <summary className="min-h-11 max-w-3xl cursor-pointer py-3 text-sm font-medium text-brand-strong">Prefere preencher o plano do zero?</summary>
            <div className="mt-3">{manualForm}</div>
          </details>
          <PastPlans plans={pastPlans} />
        </>
      );
    }

    return (
      <>
        <PageHeader level={2} title="Plano de ensino (PAEE e PEI)" />
        {pageNotice}
        <FederalGuidance rules={PLAN_RULES} summary="Quem elabora o PAEE e o PEI" className="mb-6 max-w-3xl" />
        <Card className="mb-6 max-w-3xl border-brand/30 bg-brand-soft/40">
          <SectionTitle><span className="flex items-center gap-2"><Sparkles size={16} aria-hidden /> {aiOn ? "Peça uma proposta aos agentes de IA" : "Peça uma proposta automática"}</span></SectionTitle>
          <ConsentNote show={consentMissing} />
          <Steps
            label="Como a proposta é feita"
            items={aiOn
              ? [
                  { icon: ScanSearch, label: "Analista lê o estudo de caso" },
                  { icon: Target, label: "Três agentes propõem o PAEE, o PEI e os objetivos" },
                  { icon: ShieldCheck, label: "Revisor confere" },
                  { icon: UserCheck, label: "Você decide e ativa" },
                ]
              : [
                  { icon: ClipboardList, label: "Estudo de caso e perfil" },
                  { icon: Cog, label: "As regras da plataforma propõem" },
                  { icon: UserCheck, label: "Você decide e ativa" },
                ]}
          />
          {!aiOn && !consentMissing ? <p className="mt-3 text-sm leading-relaxed text-ink-soft">A IA ainda não foi ligada pela Secretaria: o plano é proposto pelas regras da plataforma.</p> : null}
          {hasData ? (
            <ActionForm action={generate} className="mt-4">
              <PendingButton className={BUTTON_CLS.primary} pendingText={aiOn ? "Os agentes estão analisando o caso e montando o plano." : "Preparando a proposta…"} wait={aiOn ? "plano" : undefined}>
                <Sparkles size={16} aria-hidden /> Preparar proposta de plano
              </PendingButton>
            </ActionForm>
          ) : (
            <p className="mt-4 rounded-xl bg-paper-raised p-3 text-sm text-ink-soft">
              Para pedir uma proposta, faça antes o <Link href={`/estudantes/${id}/estudo-de-caso`} className="font-medium text-brand-strong underline underline-offset-4">estudo de caso</Link> ou preencha <Link href={`/estudantes/${id}/perfil`} className="font-medium text-brand-strong underline underline-offset-4">Como aprende</Link>.
            </p>
          )}
        </Card>
        {manualForm}
        <PastPlans plans={pastPlans} />
      </>
    );
  }

  const addObjective = createObjective.bind(null, id, plan.id);
  // "Usar como objetivo" na sondagem: o formulário abre com a sugestão e o apoio da última aplicação.
  const latestAssessment = editable && suggestionId ? await prisma.assessment.findFirst({ where: { studentId: id }, orderBy: { appliedAt: "desc" }, select: { answers: true } }) : null;
  const draft = editable && suggestionId ? objectiveFromItem(suggestionId, latestAssessment ? answersOf(latestAssessment.answers) : {}) : null;
  const review = reviewPlan.bind(null, id, plan.id);
  const close = closePlan.bind(null, id, plan.id);
  const updateDocuments = updatePlanDocuments.bind(null, id, plan.id);
  // Conteúdo mínimo e autoria do PAEE e do PEI (Portaria, arts. 10 e 11; INEP).
  const missing = missingPlanItems(plan);
  const missingTotal = missingCount(plan);
  const studentRecord = await prisma.student.findUniqueOrThrow({ where: { id }, select: { census: true, caseStudy: { select: { content: true } } } });
  const differences = censusDifferences(plan, censusMetaOf(studentRecord.census));
  const suggested = planDefaultsFromCaseStudy(parseCaseStudy(studentRecord.caseStudy?.content));
  // "Completar o PAEE e o PEI" com o rascunho automático da pessoa, se houver (o de um plano anterior não vale).
  const typedDocuments = editable ? await loadDraft(viewer, id, "plano-documentos", plan.createdAt) : null;
  const savedLater = typedDocuments ? await changedSince(id, PLAN_DOCUMENTS_DETAIL, typedDocuments.updatedAt) : null;
  const documentValues: Partial<PlanDocuments> = typedDocuments
    ? planDocumentsFromForm(draftReader(typedDocuments.fields).get)
    : { ...plan, aeeServices: plan.aeeServices ?? suggested.aeeServices ?? null, assessmentAccessibility: plan.assessmentAccessibility ?? suggested.assessmentAccessibility ?? null };
  const documentSteps = planDocumentSteps("editar", documentValues);
  const reviews = reviewSummary(plan.reviews);
  const hasActiveObjectives = plan.objectives.some((objective) => objective.status === "ativo");
  const dua = { supports: can.edit ? await listStudentSupports(viewer, id) : [], canPlan: can.dua };
  const duaByObjective = plan.objectives
    .map((objective) => ({ objective, supports: dua.supports.filter((support) => (support.data.planLinks ?? []).some((link) => link.planId === plan.id && link.objectiveId === objective.id)) }))
    .filter((group) => group.supports.length);
  const [{ latest: latestSupport, tips, entries: lessonEntries }, stepBoxes] = await Promise.all([
    lessonsByObjective(id, plan.objectives.map((objective) => objective.id)),
    objectiveStepBoxes(plan.objectives.filter((objective) => objective.status === "ativo")),
  ]);
  // Revisão guiada: cada objetivo aberto com onde está e a escolha que reflete a situação dele.
  const reviewing = openObjectives(plan.objectives).map((objective) => ({
    objective,
    field: reviewField(objective.id),
    choice: reviewChoiceOf(objective.status),
    reading: reviewReading(latestSupport.get(objective.id)?.level ?? null, objective.targetSupport),
  }));
  const reviewFields = Object.fromEntries([...reviewing.map(({ field, choice }) => [field, `${field}-${choice}`]), ["summary", "review-summary"]]);

  const today = new Date();
  const elapsed = percentOf(today.getTime() - plan.createdAt.getTime(), new Date(plan.reviewDate).getTime() - plan.createdAt.getTime());
  const elapsedPct = elapsed === null ? null : Math.min(100, Math.max(0, elapsed));
  const deadline = reviewDeadline(plan.reviewDate, today);
  const late = deadline.state === "vencida";
  const objectiveStatus = segmentsOf(OBJECTIVE_STATUS, (status) => plan.objectives.filter((objective) => objective.status === status).length);
  const onlyStatus = onlyPart(objectiveStatus);

  return (
    <>
      <PageHeader level={2}
        title="Plano de ensino (PAEE e PEI)"
        lede={`Criado em ${formatDate(plan.createdAt)} · data de revisão: ${formatDate(plan.reviewDate)}`}
        actions={<div className="flex flex-wrap items-center gap-2"><PillLink slug="objetivo-bncc" />{overdue ? <StatusBadge kind="late">Revisão vencida</StatusBadge> : <Badge tone="good">Plano ativo</Badge>}</div>}
      />
      {pageNotice}
      <FederalGuidance rules={PLAN_RULES} summary="Quem elabora o PAEE e o PEI" className="mb-6 max-w-3xl" />

      {editable && !hasActiveObjectives ? (
        <Card className="mb-6 max-w-3xl border-brand/30 bg-brand-soft/50">
          <SectionTitle>Próximo passo: definir um objetivo</SectionTitle>
          <Link href="#novo-objetivo" className={BUTTON_CLS.primary}>
            Definir o objetivo <ArrowRight size={16} aria-hidden />
          </Link>
        </Card>
      ) : null}

      <section aria-labelledby="andamento" className="mb-6 max-w-3xl">
      <SectionHeading id="andamento">Andamento do plano</SectionHeading>
      <DataBoard className="md:grid-cols-2">
        {/* O anel só enquanto está no prazo; vencida, o atraso em coral, sem anel cheio que pareça prazo restante. */}
        <DataCard title={late ? "Revisão do plano atrasada" : "Até a revisão do plano"}>
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            {late ? null : <RingStat id="ppi-prazo" value={elapsedPct} label="Tempo do plano já percorrido" size={96} />}
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-display font-bold text-3xl leading-none tracking-tight text-ink tabular-nums">
                {deadline.state === "hoje" ? "Hoje" : deadline.days}
                {deadline.state === "hoje" ? null : <span className="ml-1 text-xl text-ink-soft">{deadline.days === 1 ? "dia" : "dias"}{late ? " de atraso" : ""}</span>}
              </p>
              <p className="mt-2"><StatusBadge kind={DEADLINE_BADGE[deadline.state].kind}>{DEADLINE_BADGE[deadline.state].text}</StatusBadge></p>
              <p className="mt-2 text-sm text-ink-soft tabular-nums">Marcada para {formatDate(plan.reviewDate)}</p>
              {editable && deadline.state !== "no_prazo" ? <Link href="#revisao" className={`${BUTTON_CLS.secondary} mt-3`}><CalendarCheck size={16} aria-hidden /> Revisar agora</Link> : null}
              {late ? null : (
                <HowToRead summary="Como ler o anel">
                  {elapsedPct === null ? "Sem base para calcular o tempo percorrido." : `O anel mostra o tempo já percorrido desde a criação do plano: ${elapsedPct}%.`}
                </HowToRead>
              )}
            </div>
          </div>
        </DataCard>
        <DataCard title="Situação dos objetivos">
          {/* Todos na mesma situação: o número e a situação em palavras; o anel de 100% de uma cor não compara nada. */}
          {onlyStatus ? (
            <div data-objetivos-do-plano>
              <p className="font-display font-bold text-3xl leading-none tracking-tight text-ink tabular-nums">
                {onlyStatus.value} <span className="text-xl text-ink-soft">{onlyStatus.value === 1 ? "objetivo" : "objetivos"}</span>
              </p>
              <p className="mt-2 text-sm text-ink-soft">{onlyStatus.value === 1 ? `No plano, ${onlyStatus.label.toLowerCase()}.` : `No plano, todos ${STATUS_PLURAL[onlyStatus.key] ?? onlyStatus.label.toLowerCase()}.`}</p>
            </div>
          ) : plan.objectives.length ? (
            <div className="flex min-w-0 flex-wrap items-center gap-4">
              <HatchedDonut id="ppi-objetivos" segments={objectiveStatus} size={96} thickness={13} label={`Objetivos do plano: ${objectiveStatus.map((segment) => `${segment.label.toLowerCase()} ${segment.value}`).join(", ")}`}>
                <span className="font-display font-bold text-2xl leading-none text-ink tabular-nums">{plan.objectives.length}</span>
                <span className="mt-0.5 text-sm text-ink-soft">{plan.objectives.length === 1 ? "objetivo" : "objetivos"}</span>
              </HatchedDonut>
              <div className="min-w-0 flex-1 basis-40"><Legend segments={objectiveStatus} /></div>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">Nenhum objetivo ainda.</p>
          )}
        </DataCard>
      </DataBoard>
      </section>

      <Card id="revisao" className="mb-6 max-w-3xl scroll-mt-6">
        <SectionTitle>Revisão do plano</SectionTitle>
        <p className="mb-4 text-sm leading-relaxed text-ink-soft">
          {reviews.total
            ? `${reviews.total} ${reviews.total === 1 ? "revisão" : "revisões"}, ${reviews.onTime} no prazo · próxima em ${formatDate(plan.reviewDate)}`
            : `Nenhuma revisão ainda · primeira em ${formatDate(plan.reviewDate)}`}
        </p>
        {editable ? <details open={deadline.state !== "no_prazo"} className="rounded-2xl bg-surface-muted p-4">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-brand-strong"><CalendarCheck size={16} aria-hidden /> Registrar a revisão feita com a equipe</summary>
          <ActionForm action={review} fields={reviewFields} className="mt-3 grid gap-4">
            {reviewing.length ? (
              <div className="grid gap-3">
                <p className="text-sm leading-relaxed text-ink">Para cada objetivo, o que a equipe decidiu? O resumo da revisão sai montado destas escolhas.</p>
                {reviewing.map(({ objective, field, choice, reading }) => (
                  <div key={objective.id} className="min-w-0 rounded-xl border border-line bg-paper p-3.5">
                    <fieldset data-decisao={objective.id} data-acao={objective.action} aria-describedby={`${field}-leitura`} className="min-w-0">
                      <legend className="text-sm font-medium leading-relaxed text-ink">{withoutSupportCodes(objective.description)}</legend>
                      <p id={`${field}-leitura`} data-leitura className="mt-1 flex items-start gap-1.5 text-sm leading-relaxed text-ink-soft">
                        {reading.reached ? <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-green" /> : null}
                        {reading.text}
                      </p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-3">
                        {REVIEW_CHOICES.map((item) => (
                          <label key={item} className={choiceCls}>
                            <input type="radio" id={`${field}-${item}`} name={field} value={item} defaultChecked={item === choice} required className="size-4 shrink-0 accent-[var(--brand)]" />
                            {REVIEW_CHOICE[item].label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                ))}
              </div>
            ) : null}
            {reviewing.length ? (
              <Field id="review-summary" label="O que mais a equipe decidiu?" hint="Opcional. Ex.: apoio reduzido, nova estratégia na sala comum, combinado com a família.">
                {(control) => <textarea {...control} name="summary" maxLength={600} rows={3} className={textareaCls} />}
              </Field>
            ) : (
              <Field id="review-summary" label="O que a equipe decidiu? (obrigatório)" hint="Ex.: objetivos mantidos, apoio reduzido, nova estratégia na sala comum.">
                {(control) => <textarea {...control} name="summary" required maxLength={600} rows={4} className={textareaCls} />}
              </Field>
            )}
            <div className="max-w-xs">
              <label htmlFor="next-review" className={labelCls}>Próxima revisão (obrigatório)</label>
              <input id="next-review" name="nextReviewDate" type="date" required defaultValue={suggestedNextReview()} className={inputCls} />
            </div>
            <div><PendingButton className={BUTTON_CLS.primary} pendingText="Registrando a revisão…"><CalendarCheck size={16} aria-hidden /> Registrar revisão</PendingButton></div>
          </ActionForm>
        </details> : null}
        {plan.reviews.length ? (
          <ol aria-label="Revisões registradas" className="mt-4 grid gap-3">
            {plan.reviews.map((item) => (
              <li key={item.id} className="rounded-xl border border-line p-3.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                  {formatDate(item.reviewedAt)}
                  {item.onTime ? <Badge tone="good">No prazo</Badge> : <Badge tone="mid">Fora do prazo (marcada para {formatDate(item.dueDate)})</Badge>}
                </p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink">{item.summary}</p>
                <p className="mt-1.5 text-sm text-ink-soft">{item.reviewerName} · próxima: {formatDate(item.nextReviewDate)}</p>
              </li>
            ))}
          </ol>
        ) : null}
      </Card>

      <Card className="mb-4 max-w-3xl">
        <SectionTitle>O que o estudante já consegue fazer</SectionTitle>
        <p className="text-sm leading-relaxed text-ink">{plan.initialSituation}</p>
      </Card>
      <div className="mb-4 grid min-w-0 max-w-3xl gap-4">
        <PlanDocumentCard id="paee" title="PAEE" norm="art. 10" teacherLabel={PLAN_FIELD_LABEL.aeeTeacher} teacher={plan.aeeTeacher} participants={plan.participants} items={PAEE_ITEMS} plan={plan} missing={missing.paee} alsoMissing={missing.authorship.filter((item) => item.key === "participants").map((item) => item.label)} showMissing={editable} />
        <PlanDocumentCard id="pei" title="PEI" norm="art. 11" teacherLabel={PLAN_FIELD_LABEL.regularTeacher} teacher={plan.regularTeacher} items={PEI_ITEMS} plan={plan} missing={missing.pei} showMissing={editable} differences={differences} />
      </div>
      {editable ? (
        <details id="completar-paee-pei" open={Boolean(typedDocuments)} className="mb-6 max-w-3xl scroll-mt-6 rounded-2xl border border-line p-4 xl:max-w-5xl">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 py-2 text-sm font-medium text-brand-strong">
            <FilePen size={16} aria-hidden /> {missingTotal ? "Completar o PAEE e o PEI" : "Editar o PAEE e o PEI"}
            {missingTotal ? <Badge tone="mid">{missingTotal} a registrar</Badge> : null}
          </summary>
          <div className="mt-4 grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
            <FormSteps label="Partes do PAEE e do PEI" title="Passos do PAEE e do PEI" steps={documentSteps} className="hidden self-start xl:sticky xl:top-[calc(var(--sticky-offset,0px)_+_16px)] xl:col-start-2 xl:row-start-1 xl:block" />
            <FormStepsMenu label="Partes do PAEE e do PEI" title="Passos do PAEE e do PEI" steps={documentSteps} className="xl:hidden" />
            <div className="min-w-0 xl:col-start-1 xl:row-start-1">
              {typedDocuments ? (
                <DraftRestored
                  savedAt={typedDocuments.updatedAt}
                  newer={savedLater}
                  discard={discardFormDraft.bind(null, id, "plano-documentos", `/estudantes/${id}/ppi`)}
                />
              ) : null}
              {/* Descartado ou salvo, o rascunho some e o formulário recomeça do que está salvo. */}
              <ActionForm key={typedDocuments ? "rascunho" : "salvo"} action={updateDocuments} className="flex flex-col gap-5">
                <PlanDocumentFields idPrefix="editar" defaults={documentValues} />
                <div className="save-bar flex flex-wrap items-center gap-3">
                  <DraftAutosave save={saveFormDraft.bind(null, id, "plano-documentos")} savedAt={typedDocuments ? typedDocuments.updatedAt.toISOString() : null} />
                  <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando o PAEE e o PEI…"><Save size={16} aria-hidden /> Salvar o PAEE e o PEI</PendingButton>
                </div>
              </ActionForm>
            </div>
          </div>
        </details>
      ) : null}

      <section aria-labelledby="objetivos-de-aprendizagem" className="mb-6 max-w-3xl">
      <SectionHeading id="objetivos-de-aprendizagem" className="mb-3">Objetivos de aprendizagem</SectionHeading>
      <HowToRead className="mb-3" summary="Como ler os objetivos">
        <p>Um objetivo observável descreve algo que o estudante faz e como você reconhece o resultado. Exemplo: identificar o próprio nome entre cinco opções, com pista visual, em quatro de cinco tentativas.</p>
      </HowToRead>
      <div className="space-y-3">
        {plan.objectives.map((obj) => {
          const markDone = markObjectiveStatus.bind(null, id, obj.id, "alcancado");
          const markReview = markObjectiveStatus.bind(null, id, obj.id, "em_revisao");
          const markActive = markObjectiveStatus.bind(null, id, obj.id, "ativo");
          const latest = latestSupport.get(obj.id);
          const steps = stepsFor(obj, lessonEntries);
          // A mesma leitura do Resumo: com a última aula na meta, o objetivo ativo pede a decisão.
          const reachedInLessons = obj.status === "ativo" && steps.trend.reason === "meta";
          const tip = tips.get(obj.id);
          const due = obj.status === "ativo" ? objectiveDeadline(obj, today) : null;
          const stepBox = stepBoxes.get(obj.id);
          return (
            <Card key={obj.id} id={`objetivo-${obj.id}`} className="scroll-mt-24">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="max-w-xl text-sm leading-relaxed text-ink">{withoutSupportCodes(obj.description)}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={toneOf(OBJECTIVE_STATUS, obj.status)}>{labelOf(OBJECTIVE_STATUS, obj.status)}</Badge>
                  {obj.status === "ativo" ? <TrendChip reading={steps.trend} /> : null}
                  {/* Até quando, só enquanto o objetivo é trabalhado: perto em âmbar, vencido em coral. */}
                  {due ? <span data-prazo><StatusBadge kind={DEADLINE_BADGE[due.state].kind}>{due.label}</StatusBadge></span> : null}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                <Badge>{DIMENSIONS[obj.dimension] ?? obj.dimension}</Badge>
                <Badge tone={toneOf(OBJECTIVE_FOLLOWER, obj.followedBy)}>Acompanha: {labelOf(OBJECTIVE_FOLLOWER, obj.followedBy)}</Badge>
                {obj.bnccCode ? <BnccTag code={obj.bnccCode} detail /> : null}
              </div>
              {/* Os degraus do objetivo, os mesmos do Resumo e da Evolução. */}
              <SupportSteps data={steps} size="regular" name={obj.action} className="mt-4 max-w-xl" />
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
                No início: {supportInfo(obj.currentSupport).label} · meta: {supportInfo(obj.targetSupport).label}
                {latest ? ` · último registro de aula em ${formatDate(latest.date)}, ${plural(latest.count, "registro", "registros")}` : ""}.
              </p>
              {reachedInLessons ? <p data-meta-nas-aulas className="mt-2 max-w-xl text-sm leading-relaxed text-ink">{trendMessage(steps.trend, steps.total)}</p> : null}
              {/* O que ficou para tentar: a próxima aula começa de onde a última parou. */}
              {tip ? (
                <p data-ultima-aula className="mt-4 max-w-xl rounded-xl bg-brand-soft p-3 text-sm leading-relaxed text-ink">
                  <span className="font-medium">{tip.lead}: </span>{tip.text}
                </p>
              ) : null}
              {/* O próximo degrau, proposto pelos registros: só com aula registrada ou decisão anterior. */}
              {stepBox && (stepBox.lessons || stepBox.history.length) ? <ObjectiveStepBox studentId={id} objectiveId={obj.id} action={obj.action} box={stepBox} editable={editable} /> : null}
              {editable && obj.status === "ativo" ? (
                <div className="mt-4 flex flex-wrap items-start gap-2">
                  <Link href={lessonLogHref(id, obj.id)} className={BUTTON_CLS.secondary}><NotebookPen size={16} aria-hidden /> Registrar aula<span className="sr-only">: {obj.action}</span></Link>
                  <Link href={objectiveAdjustHref(id, obj.id)} className={BUTTON_CLS.quiet}><ACTION_ICONS.editar size={16} aria-hidden /> Ajustar<span className="sr-only"> o objetivo: {obj.action}</span></Link>
                  <ActionForm action={markDone}><PendingButton className={reachedInLessons ? BUTTON_CLS.secondary : BUTTON_CLS.quiet} pendingText="Marcando como alcançado…"><CircleCheck size={16} aria-hidden className="text-green" /> Marcar como alcançado</PendingButton></ActionForm>
                  <ActionForm action={markReview}><PendingButton className={BUTTON_CLS.quiet} pendingText="Marcando para revisão…"><TriangleAlert size={16} aria-hidden className="text-amber" /> Marcar para revisão</PendingButton></ActionForm>
                </div>
              ) : null}
              {/* Em revisão ou alcançado não é beco sem saída: ajustar e voltar, ou voltar como está. */}
              {editable && obj.status === "em_revisao" ? (
                <div className="mt-4 rounded-xl bg-paper p-4">
                  <p className="mb-3 text-sm leading-relaxed text-ink">Ajuste o objetivo e volte a trabalhar com ele, ou volte como está.</p>
                  <div className="flex flex-wrap items-start gap-2">
                    <Link href={objectiveAdjustHref(id, obj.id, { reactivate: true })} className={BUTTON_CLS.secondary}><ACTION_ICONS.editar size={16} aria-hidden /> Ajustar e voltar a trabalhar<span className="sr-only">: {obj.action}</span></Link>
                    <ActionForm action={markActive}><PendingButton className={BUTTON_CLS.quiet} pendingText="Voltando a trabalhar…"><ACTION_ICONS.desfazer size={16} aria-hidden /> Voltar a trabalhar<span className="sr-only"> com o objetivo: {obj.action}</span></PendingButton></ActionForm>
                    <ActionForm action={markDone}><PendingButton className={BUTTON_CLS.quiet} pendingText="Marcando como alcançado…"><CircleCheck size={16} aria-hidden className="text-green" /> Marcar como alcançado</PendingButton></ActionForm>
                  </div>
                </div>
              ) : null}
              {editable && obj.status === "alcancado" ? (
                <div className="mt-4">
                  <ActionForm action={markActive}><PendingButton className={BUTTON_CLS.quiet} pendingText="Voltando a trabalhar…"><ACTION_ICONS.desfazer size={16} aria-hidden /> Voltar a trabalhar<span className="sr-only"> com o objetivo: {obj.action}</span></PendingButton></ActionForm>
                </div>
              ) : null}
              {notice?.objective === obj.id ? <CreatedNotice className="mt-4">{PLAN_NOTICE_TEXT[notice.notice]}</CreatedNotice> : null}
            </Card>
          );
        })}
      </div>
      </section>

      {duaByObjective.length || dua.canPlan ? (
        <Card className="mb-6 min-w-0 max-w-3xl">
          <SectionTitle>Planejamento com DUA ligado a este plano</SectionTitle>
          {duaByObjective.length ? (
            <ul className="space-y-4">
              {duaByObjective.map(({ objective, supports }) => (
                <li key={objective.id} className="min-w-0">
                  <p className="break-words text-sm font-medium text-ink">{withoutSupportCodes(objective.description)}</p>
                  <ul className="mt-1 space-y-1">
                    {supports.map((support) => (
                      <li key={support.id} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                        {support.canOpenPlanning ? (
                          <Link href={`/planejamento/${support.planningId}/apoios#apoio-${support.id}`} className="inline-flex min-h-11 min-w-0 items-center break-words font-medium text-brand-strong underline underline-offset-4">{support.planningTitle}</Link>
                        ) : (
                          <span className="min-w-0 break-words py-2 text-ink">{support.planningTitle}</span>
                        )}
                        <ReviewBadge state={support.state} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed text-ink-soft">
              Nenhum apoio com DUA ligado ainda.{" "}
              <Link href={`/estudantes/${id}/atividades/dua`} className="font-medium text-brand-strong underline underline-offset-4">Planejar a participação em uma atividade</Link>
            </p>
          )}
          <Assurances className="mt-4" label="Sobre os apoios das atividades" items={[{ icon: ShieldCheck, text: "Apoios de atividade não mudam o plano" }]} />
        </Card>
      ) : null}

      {editable ? (
      <div id="novo-objetivo" className="max-w-3xl scroll-mt-6">
        <Card>
          <SectionTitle>Definir um objetivo de aprendizagem</SectionTitle>
          <p className={`${hintCls} mb-5`}>As respostas formam a frase do objetivo. Campos com * são obrigatórios.</p>
          {draft ? (
            <p className="mb-5 rounded-xl bg-sky-soft px-4 py-3 text-sm leading-relaxed text-sky-ink">
              Da sondagem: área, ação, habilidade da BNCC e apoio já preenchidos. Complete a condição e o critério.
            </p>
          ) : null}
          <ActionForm key={suggestionId ?? "novo"} action={addObjective} success="Objetivo salvo no plano." className="grid min-w-0 gap-4 sm:grid-cols-2 [&>[role=alert]]:col-span-full [&>[role=status]]:col-span-full">
            {draft ? <input type="hidden" name="origem" value="sondagem" /> : null}
            <ObjectiveFields studentId={id} defaults={draft ?? undefined} />
            <ChoiceField name="deadlineWeeks" label="Prazo para acompanhar" options={DEADLINE_WEEKS} defaultValue="6" required otherType="number" otherMin={1} otherMax={52} otherPlaceholder="Semanas" />
            <div className="min-w-0">
              <label htmlFor="currentSupport" className={labelCls}>Apoio necessário hoje</label>
              <select id="currentSupport" name="currentSupport" defaultValue={draft?.currentSupport ?? 2} className={inputCls}>
                {SUPPORT_LEVELS.map((l) => <option key={l.level} value={l.level}>{l.label}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="targetSupport" className={labelCls}>Apoio que queremos alcançar</label>
              <select id="targetSupport" name="targetSupport" defaultValue={draft?.targetSupport ?? 1} className={inputCls}>
                {SUPPORT_LEVELS.map((l) => <option key={l.level} value={l.level}>{l.label}</option>)}
              </select>
            </div>
            <FollowedByField className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando o objetivo…"><Save size={16} aria-hidden /> Salvar objetivo no plano</PendingButton>
            </div>
          </ActionForm>
        </Card>
      </div>
      ) : null}

      {editable ? <details className="mt-8 max-w-3xl rounded-2xl border border-line p-4">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink">Encerrar este plano</summary>
        <Assurances
          className="mt-2"
          label="Ao encerrar"
          items={[
            { icon: History, text: "Plano e revisões ficam no histórico" },
            { icon: FilePlus, text: "Depois, a equipe faz outro plano" },
          ]}
        />
        <ActionForm action={close} className="mt-4 grid gap-4">
          <ChoiceField name="reason" label="Por que o plano está sendo encerrado? (obrigatório)" options={[...CLOSE_REASONS]} required otherPlaceholder="Descreva o motivo" />
          <div><PendingButton className={BUTTON_CLS.danger} pendingText="Encerrando o plano…"><Archive size={16} aria-hidden /> Encerrar o plano</PendingButton></div>
        </ActionForm>
      </details> : null}

      <PastPlans plans={pastPlans} />
    </>
  );
}

// Por objetivo: o apoio da última aula (com quantas houve) e o que ficou para tentar na seguinte.
async function lessonsByObjective(studentId: string, objectiveIds: string[]) {
  const prisma = await db();
  const latest = new Map<string, { level: number; date: Date; count: number }>();
  if (!objectiveIds.length) return { latest, tips: new Map<string, LessonTip>(), entries: [] };
  const entries = await prisma.diaryEntry.findMany({
    where: { studentId, objectiveId: { in: objectiveIds } },
    select: { id: true, objectiveId: true, supportLevel: true, participation: true, date: true, recommendation: true, authorName: true, authorRole: true },
    orderBy: { date: "asc" },
  });
  for (const entry of entries) {
    if (!entry.objectiveId) continue;
    latest.set(entry.objectiveId, { level: entry.supportLevel, date: entry.date, count: (latest.get(entry.objectiveId)?.count ?? 0) + 1 });
  }
  return { latest, tips: lastLessonTips(entries), entries };
}


function ProposalReview({ studentId, studentName, proposal, analysis, trace, source, createdBy, createdAt, aiOn, documentDefaults }: {
  studentId: string;
  studentName: string;
  proposal: PlanProposal;
  analysis: CaseAnalysis | null;
  trace: TraceStep[];
  source: string;
  createdBy: string;
  createdAt: Date;
  aiOn: boolean;
  documentDefaults: Partial<PlanDocuments>;
}) {
  const activate = activatePlanDraft.bind(null, studentId);
  const discard = discardPlanDraft.bind(null, studentId);
  const regenerate = generatePlanDraft.bind(null, studentId);
  return (
    <Card className="max-w-3xl scroll-mt-6 border-brand/30">
      <div id="proposta" className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Proposta de plano</SectionTitle>
          <p className="-mt-2 text-sm text-ink-soft">Pedida por {createdBy} em {formatDate(createdAt)}.</p>
        </div>
        <Badge tone={source === "ia" ? "info" : "neutral"}>{source === "ia" ? <><Sparkles size={12} aria-hidden /> Proposta da IA</> : "Proposta das regras da plataforma"}</Badge>
      </div>

      {analysis ? (
        <section aria-labelledby="analise-titulo" className="mb-5 rounded-2xl bg-surface-muted p-4">
          <h3 id="analise-titulo" className="text-sm font-semibold">Análise do caso</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink">{analysis.sintese}</p>
          {analysis.prioridades.length ? (
            <ul className="mt-3 space-y-1 text-sm text-ink-soft">
              {analysis.prioridades.map((item) => <li key={item.dimension}><span className="font-medium text-ink">{DIMENSIONS[item.dimension] ?? item.dimension}:</span> {item.justificativa}</li>)}
            </ul>
          ) : null}
          {analysis.cuidados.length ? <p className="mt-3 text-sm text-ink-soft"><span className="font-medium text-ink">Cuidados:</span> {analysis.cuidados.join("; ")}</p> : null}
        </section>
      ) : null}

      <details className="mb-5 rounded-2xl border border-line px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-ink-soft">Como esta proposta foi feita</summary>
        <ol className="mb-4 space-y-2 text-sm">
          {trace.map((step, index) => <li key={index} className="flex gap-2"><span className="font-medium text-ink">{step.agent}:</span><span className="text-ink-soft">{step.summary}</span></li>)}
        </ol>
      </details>

      <ActionForm action={activate}>
        <div className="space-y-6">
          <MultiChoiceField name="initialSituation" label="O que o estudante já consegue fazer? *" options={INITIAL_SITUATION_OPTIONS} defaultValue={proposal.initialSituation} required />
          <PlanDocumentFields
            idPrefix="proposta"
            defaults={mergeProposalDefaults(documentDefaults, proposal)}
          />
          <div>
            <label htmlFor="proposal-review-date" className={labelCls}>Quando a equipe vai revisar este plano? *</label>
            <input id="proposal-review-date" name="reviewDate" type="date" required defaultValue={addDays(brDay(), proposal.reviewWeeks * 7)} className={inputCls} />
          </div>
          <fieldset>
            <legend className={labelCls}>Objetivos propostos: marque os que entram no plano</legend>
            <div className="space-y-3">
              {proposal.objectives.map((objective, index) => (
                <label key={index} className="flex cursor-pointer gap-3 rounded-2xl border border-line bg-paper p-4 has-checked:border-brand has-checked:bg-brand-soft/40">
                  <input type="checkbox" name="objetivo" value={index} defaultChecked className="mt-1 size-4 shrink-0 accent-[var(--brand)]" />
                  <span className="min-w-0">
                    <span className="block text-sm leading-relaxed text-ink">{buildObjectiveDescription({ studentName, ...objective })}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
                      <Badge>{DIMENSIONS[objective.dimension] ?? objective.dimension}</Badge>
                      {objective.bnccCode ? <BnccTag code={objective.bnccCode} /> : null}
                      <SupportPill level={objective.currentSupport} /> → <SupportPill level={objective.targetSupport} />
                    </span>
                    <span className="mt-2 block text-sm leading-relaxed text-ink-soft">{objective.rationale}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-sm text-ink-soft">Depois de ativar, dá para acrescentar ou revisar objetivos.</p>
          </fieldset>
          <AIDisclaimer />
          <PendingButton className={BUTTON_CLS.primary} pendingText="Ativando o plano…">Ativar plano com os objetivos marcados <ArrowRight size={16} aria-hidden /></PendingButton>
        </div>
      </ActionForm>

      <div className="mt-6 flex flex-wrap items-start gap-3 border-t border-line pt-4">
        <ActionForm action={regenerate} className="has-[[data-testid=espera-jardim]]:basis-full">
          <PendingButton className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-soft px-4 text-sm font-medium text-brand-strong hover:bg-lilac" pendingText={aiOn ? "Os agentes estão preparando outra proposta." : "Preparando outra proposta…"} wait={aiOn ? "plano" : undefined}>
            <Sparkles size={16} aria-hidden /> Gerar outra proposta
          </PendingButton>
        </ActionForm>
        <ActionForm action={discard}>
          <PendingButton className={BUTTON_CLS.danger} pendingText="Descartando a proposta…"><Trash2 size={16} aria-hidden /> Descartar proposta</PendingButton>
        </ActionForm>
      </div>
    </Card>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function PlanDocumentCard({ id, title, norm, teacherLabel, teacher, participants, items, plan, missing, alsoMissing = [], showMissing, differences = [] }: {
  id: string;
  title: string;
  norm: string;
  teacherLabel: string;
  teacher: string | null;
  participants?: string | null;
  items: readonly PlanItem[];
  plan: Partial<PlanDocuments>;
  missing: readonly PlanItem[];
  alsoMissing?: readonly string[];
  showMissing: boolean;
  differences?: readonly CensusDifference[];
}) {
  const recorded = items.filter((item) => plan[item.key]?.trim());
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="ui-card min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={`${id}-titulo`} className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
        <span className="text-sm text-ink-soft">Portaria MEC nº 421/2026, {norm}</span>
      </div>
      <dl className="grid gap-3 text-sm">
        {teacher ? <div><dt className="font-medium text-ink">{teacherLabel}</dt><dd className="mt-1 break-words text-ink-soft">{teacher}</dd></div> : null}
        {participants ? <div><dt className="font-medium text-ink">{PLAN_FIELD_LABEL.participants}</dt><dd className="mt-1 break-words text-ink-soft">{participants}</dd></div> : null}
        {recorded.map((item) => <div key={item.key}><dt className="font-medium text-ink">{item.label}</dt><dd className="mt-1 break-words text-ink-soft">{plan[item.key]}</dd></div>)}
      </dl>
      {showMissing && (missing.length || alsoMissing.length || !teacher) ? (
        <p className="mt-3 text-sm text-amber">
          <a href="#completar-paee-pei" className="underline underline-offset-4">A registrar</a>: {[!teacher && teacherLabel, ...missing.map((item) => item.label), ...alsoMissing].filter((label): label is string => Boolean(label)).map(lowerFirst).join(", ")}.
        </p>
      ) : null}
      {/* Para conferir, sem impedir nada: o Educacenso recusa o vínculo no AEE sem tipo de atendimento. */}
      {showMissing && missing.some((item) => item.key === "aeeServices") ? (
        <p className="mt-3 rounded-xl bg-amber-soft px-3 py-2.5 text-sm text-amber">
          Para conferir: sem os atendimentos do AEE no plano, a escola fica sem referência para o tipo de atendimento, que o Educacenso exige no vínculo do AEE.
        </p>
      ) : null}
      {differences.length ? (
        <div className="mt-3 rounded-xl bg-amber-soft px-3 py-2.5 text-sm text-amber">
          <p className="font-medium">Diferente do último arquivo do Censo</p>
          <ul className="mt-1 grid gap-1">
            {differences.map((difference) => <li key={difference.key} className="break-words">{difference.label} no Censo: {difference.census.join(", ") || "nenhum"}.</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function PastPlans({ plans }: { plans: { id: string; createdAt: Date; closedAt: Date | null; closedReason: string | null; objectives: { status: string }[]; reviews: { onTime: boolean }[] }[] }) {
  if (!plans.length) return null;
  return (
    <section aria-labelledby="planos-anteriores" className="mt-8 max-w-3xl">
      <SectionHeading id="planos-anteriores" className="mb-3">Planos anteriores</SectionHeading>
      <ol className="grid gap-3">
        {plans.map((past) => {
          const reached = past.objectives.filter((objective) => objective.status === "alcancado").length;
          const reviews = reviewSummary(past.reviews);
          return (
            <li key={past.id} className="rounded-2xl border border-line bg-paper-raised p-4">
              <p className="text-sm font-medium text-ink">De {formatDate(past.createdAt)} a {past.closedAt ? formatDate(past.closedAt) : "data não registrada"}</p>
              <p className="mt-1 text-sm text-ink-soft">{past.closedReason ?? "Encerrado"}</p>
              <p className="mt-2 text-sm tabular-nums text-ink-soft">
                {reached} de {past.objectives.length} {past.objectives.length === 1 ? "objetivo alcançado" : "objetivos alcançados"} · {reviews.total} {reviews.total === 1 ? "revisão" : "revisões"}{reviews.total ? `, ${reviews.onTime} no prazo` : ""}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
