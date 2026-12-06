import Link from "next/link";
import type { Metadata } from "next";
import { ConsentNote } from "@/components/consent-note";
import Image from "next/image";
import type { Activity } from "@prisma/client";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { generateActivitiesAction, acceptActivity, declineActivity, reuseActivityAction } from "@/actions/activities";
import { parseJson, readList } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { ACTIVITY_STATUS, ADAPTED_TASK_STATUS, CONTEXTS, labelOf, toneOf } from "@/lib/scale";
import { PageHeader, Card, SectionHeading, SectionTitle, Badge, AIDisclaimer, EmptyState } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { PendingButton } from "@/components/pending-button";
import { ActionForm } from "@/components/action-form";
import { studentAI } from "@/lib/agents/capabilities";
import { generateActivityImage, removeActivityImage } from "@/actions/activity-images";
import { ActivityImageForm } from "@/components/activity-image-form";
import { activityImageUrl, imageWidthOf } from "@/lib/images/activity-image";
import { BarList, StackedBar, segmentsOf } from "@/components/viz/charts";
import { DataBoard, DataCard } from "@/components/viz/cards";

type ActivityWithImage = Activity & { image: { altText: string; kind: string; createdAt: Date } | null; _count: { diaryEntries: number } };
import { ChoiceField } from "@/components/choice-field";
import { LESSON_TOPIC_OPTIONS, REJECT_REASON_OPTIONS } from "@/lib/form-options";
import { ArrowRight, CircleCheck, Clock, FilePen, FileUp, ImagePlus, ShieldCheck, Trash2, Wand2, X } from "lucide-react";
import { Assurances, Steps } from "@/components/explain";
import { inputCls, labelCls, BUTTON_CLS, buttonCls } from "@/components/form-styles";
import { GENERATE_IMAGES_FIELD } from "@/lib/form-options";
import { ActivityViews } from "./activity-views";
import { withoutSupportCodes } from "@/lib/without-codes";
import { ACTION_ICONS } from "@/components/icons";
import { CreatedNotice } from "@/components/created-notice";
import { originalOf } from "@/lib/activity-adjust";
import { activityAdjustHref, readActivityNotice, type ActivityNotice } from "@/lib/search-params";

const NOTICE_TEXT: Record<ActivityNotice, (activity: Activity) => string> = {
  trocada: () => "Outra sugestão pronta, no lugar da que não servia.",
  ajustada: (activity) => (activity.adjustedAt ? "Atividade ajustada e escolhida. A sugestão como veio ficou guardada." : "Atividade escolhida, sem mudanças no texto."),
  "de-novo": () => "Atividade escolhida de novo. Depois de aplicar, registre como foi.",
};

// A sugestão como veio, para comparar com o ajuste da equipe.
function OriginalSuggestion({ activity }: { activity: Activity }) {
  const original = originalOf(activity);
  if (!original) return null;
  return (
    <details className="mt-4 rounded-xl border border-line px-4 text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-ink-soft">
        Ver a sugestão como veio{activity.adjustedBy && activity.adjustedAt ? ` · ajustada por ${activity.adjustedBy} em ${formatDate(activity.adjustedAt)}` : ""}
      </summary>
      <div className="space-y-2 pb-4 leading-relaxed text-ink-soft">
        <p><span className="font-medium text-ink">Nome:</span> {original.title} · {original.durationMinutes} min</p>
        <ol className="list-decimal space-y-1 pl-4">{original.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        {original.materials.length ? <p><span className="font-medium text-ink">Materiais:</span> {original.materials.join("; ")}</p> : null}
        <p><span className="font-medium text-ink">Como responder:</span> {original.responseForm}</p>
        <p><span className="font-medium text-ink">O que observar:</span> {original.successCriterion}</p>
        {original.planB ? <p><span className="font-medium text-ink">Se não funcionar:</span> {original.planB}</p> : null}
      </div>
    </details>
  );
}



function ActivityCardView({ activity, studentId, imagesOn, notice }: { activity: ActivityWithImage; studentId: string; imagesOn: boolean; notice: ActivityNotice | null }) {
  const steps = readList(activity.steps);
  const materials = readList(activity.materials);
  const adaptations = parseJson<{ text: string; rule: string }[]>(activity.adaptations, []);
  const reviewNotes = readList(activity.reviewNotes);
  const generateImage = generateActivityImage.bind(null, studentId, activity.id);
  const removeImage = removeActivityImage.bind(null, studentId, activity.id);
  const accept = acceptActivity.bind(null, studentId, activity.id);
  const decline = declineActivity.bind(null, studentId, activity.id);
  const reuse = reuseActivityAction.bind(null, studentId, activity.id);
  const uses = activity._count.diaryEntries;

  return (
    <Card id={`atividade-${activity.id}`} className={`scroll-mt-24 ${activity.status === "rejeitada" ? "opacity-75" : ""}`}>
      {notice ? <CreatedNotice>{NOTICE_TEXT[notice](activity)}</CreatedNotice> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Badge tone={toneOf(CONTEXTS, activity.context)}>{labelOf(CONTEXTS, activity.context)}</Badge>
            <Badge tone={toneOf(ACTIVITY_STATUS, activity.status)}>{labelOf(ACTIVITY_STATUS, activity.status)}</Badge>
            {activity.source === "ia" ? <Badge tone="info">Sugestão dos agentes de IA</Badge> : null}
            {activity.adjustedAt ? <Badge tone="info">Ajustada pela equipe</Badge> : null}
          </div>
          <h3 className="break-words font-medium text-ink">{activity.title}</h3>
        </div>
        <span className="flex items-center gap-1 text-sm text-ink-soft"><Clock size={15} aria-hidden /> {activity.durationMinutes} min</span>
      </div>

      {reviewNotes.length && activity.status === "sugerida" ? (
        <div className="mt-4 rounded-xl bg-amber-soft px-4 py-3 text-sm text-amber">
          <p className="font-medium">O agente revisor pediu para você conferir:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{reviewNotes.map((note) => <li key={note}>{note}</li>)}</ul>
        </div>
      ) : null}

      {activity.image ? (
        <figure className="mt-4 print:break-inside-avoid">
          <Image
            src={activityImageUrl(activity.id, activity.image.createdAt)}
            alt={activity.image.altText}
            width={imageWidthOf(activity.image.kind)}
            height={1024}
            unoptimized
            className={`h-auto w-full rounded-xl border border-line bg-white ${imageWidthOf(activity.image.kind) > 1024 ? "max-w-2xl" : "max-w-md"}`}
          />
          <figcaption className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
            Imagem gerada por IA. Confira antes de usar com o estudante.
            {imagesOn && activity.status !== "rejeitada" ? (
              <ActionForm action={removeImage} className="print:hidden">
                <button type="submit" className={buttonCls("danger", "sm")}><Trash2 size={16} aria-hidden /> Remover imagem</button>
              </ActionForm>
            ) : null}
          </figcaption>
        </figure>
      ) : null}
      {imagesOn && activity.status !== "rejeitada" ? (
        <details className="mt-4 rounded-xl border border-line px-4 print:hidden">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-ink-soft">{activity.image ? "Trocar a imagem de apoio" : "Criar uma imagem de apoio (pictogramas)"}</summary>
          <div className="pb-4">
            <ActivityImageForm action={generateImage} hasImage={Boolean(activity.image)} />
          </div>
        </details>
      ) : null}

      <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-2 font-semibold text-ink">Como fazer</p>
          <ol className="list-decimal space-y-2 pl-4 leading-relaxed text-ink">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
        <div className="min-w-0 space-y-3">
          <div>
            <p className="mb-1 font-semibold text-ink">Materiais necessários</p>
            <p className="leading-relaxed text-ink-soft">{materials.join("; ")}</p>
          </div>
          <div>
            <p className="mb-1 font-semibold text-ink">Como o estudante pode responder</p>
            <p className="leading-relaxed text-ink-soft">{activity.responseForm}</p>
          </div>
          <div>
            <p className="mb-1 font-semibold text-ink">O que observar no resultado</p>
            <p className="leading-relaxed text-ink-soft">{activity.successCriterion}</p>
          </div>
        </div>
      </div>

      <details className="mt-4 rounded-xl bg-paper px-4 text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium text-ink">Ver apoios, adaptações e alternativa para a atividade</summary>
        <div className="space-y-3 pb-4 leading-relaxed text-ink">
          <p><span className="font-medium">Se precisar de mais apoio:</span> {withoutSupportCodes(activity.supportBelow)}</p>
          <p><span className="font-medium">Apoio planejado:</span> {withoutSupportCodes(activity.supportTarget)}</p>
          <p><span className="font-medium">Se conseguir com facilidade:</span> {activity.supportAbove}</p>
          {activity.planB ? <p><span className="font-medium">Se a atividade não funcionar:</span> {activity.planB}</p> : null}
          {activity.classParticipation ? (
            <p><span className="font-medium">Como a turma participa junto:</span> {activity.classParticipation}</p>
          ) : null}
          {adaptations.length > 0 ? (
            <div>
              <p className="font-medium">Adaptações para este estudante:</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {adaptations.map((a) => <li key={a.rule}>{a.text}</li>)}
              </ul>
            </div>
          ) : null}
        </div>
      </details>

      <OriginalSuggestion activity={activity} />

      {activity.status === "sugerida" ? (
        <div className="mt-4 space-y-3 print:hidden">
          <div className="flex flex-wrap gap-2">
            <ActionForm action={accept} className="w-full sm:w-auto">
              <button type="submit" className={`${BUTTON_CLS.primary} w-full sm:w-auto`}><CircleCheck size={16} aria-hidden /> Usar esta atividade</button>
            </ActionForm>
            <Link href={activityAdjustHref(studentId, activity.id)} className={`${BUTTON_CLS.secondary} w-full sm:w-auto`}>
              <ACTION_ICONS.editar size={16} aria-hidden /> Ajustar antes de usar<span className="sr-only">: {activity.title}</span>
            </Link>
          </div>
          <details className="rounded-xl border border-line px-4">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-ink-soft">Esta sugestão não serve para a aula?</summary>
            <ActionForm action={decline} className="grid gap-3 pb-4">
              <ChoiceField name="reason" label="Conte o motivo (opcional)" options={REJECT_REASON_OPTIONS} placeholder="Escolha um motivo" otherPlaceholder="Ex.: a turma terá passeio neste dia" />
              <div className="flex flex-wrap gap-2">
                <PendingButton name="intent" value="trocar" pendingText="Preparando outra sugestão…" className={BUTTON_CLS.secondary}><ACTION_ICONS.atualizar size={16} aria-hidden /> Trocar por outra sugestão</PendingButton>
                <PendingButton name="intent" value="rejeitar" pendingText="Rejeitando…" className={BUTTON_CLS.dangerOutline}><X size={16} aria-hidden /> Rejeitar sugestão</PendingButton>
              </div>
            </ActionForm>
          </details>
        </div>
      ) : null}
      {activity.status === "aceita" ? (
        <div className="mt-4 rounded-xl bg-brand-soft p-4 print:hidden">
          <p className="mb-3 text-sm leading-relaxed text-ink">Atividade escolhida. Depois de aplicar, registre como foi.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/estudantes/${studentId}/diario?activityId=${encodeURIComponent(activity.id)}`} className={BUTTON_CLS.primary}>Registrar como foi a aula <ArrowRight size={16} aria-hidden /></Link>
            <Link href={activityAdjustHref(studentId, activity.id)} className={BUTTON_CLS.quiet}>
              <ACTION_ICONS.editar size={16} aria-hidden /> Ajustar<span className="sr-only"> a atividade {activity.title}</span>
            </Link>
          </div>
        </div>
      ) : null}
      {activity.status === "aplicada" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper p-4 print:hidden">
          <p className="text-sm leading-relaxed text-ink">{uses === 1 ? "Aplicada em 1 aula registrada." : uses > 1 ? `Aplicada em ${uses} aulas registradas.` : "Aplicada."}</p>
          <ActionForm action={reuse}>
            <PendingButton pendingText="Escolhendo de novo…" className={BUTTON_CLS.secondary}><ACTION_ICONS.repetir size={16} aria-hidden /> Usar de novo<span className="sr-only">: {activity.title}</span></PendingButton>
          </ActionForm>
        </div>
      ) : null}
      {activity.status === "rejeitada" && activity.rejectReason ? (
        <p className="mt-3 text-sm text-ink-soft">Motivo informado: {activity.rejectReason}</p>
      ) : null}
    </Card>
  );
}

export const metadata: Metadata = { title: "Atividade" };

export default async function ActivitiesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aviso?: string | string[]; atividade?: string | string[] }> }) {
  const prisma = await db();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const notice = readActivityNotice(query);
  const noticeFor = (activityId: string) => (notice?.activity === activityId ? notice.notice : null);
  const { can } = await requireStudentPage(id, "Atividades", { tab: "atividades" });
  const [profile, objectives, activities] = await Promise.all([
    prisma.functionalProfile.findUnique({ where: { studentId: id } }),
    prisma.objective.findMany({
      where: { plan: { studentId: id, status: "ativo" }, status: "ativo" },
      orderBy: { createdAt: "asc" },
    }),
    prisma.activity.findMany({
      where: { studentId: id },
      orderBy: { createdAt: "desc" },
      include: { image: { select: { altText: true, kind: true, createdAt: true } }, _count: { select: { diaryEntries: true } } },
    }),
  ]);

  const generate = generateActivitiesAction.bind(null, id);
  const [ai, adapted] = await Promise.all([
    studentAI(id),
    prisma.adaptedTask.findMany({ where: { studentId: id }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, title: true, kind: true, status: true, createdAt: true } }),
  ]);
  const { text: aiOn, images: imagesOn } = ai;
  const consentMissing = ai.waitingConsent.text;
  const suggested = activities.filter((a) => a.status === "sugerida");
  const others = activities.filter((a) => a.status !== "sugerida");
  const statusSplit = segmentsOf(ACTIVITY_STATUS, (key) => activities.filter((a) => a.status === key).length);
  const contextRows = Object.entries(CONTEXTS).map(([key, term]) => ({ key, label: term.label, value: activities.filter((a) => a.context === key).length }));

  return (
    <>
      <PageHeader level={2}
        title="Atividade"
        actions={<PrintButton label="Imprimir atividades" />}
      />
      <ActivityViews studentId={id} can={can} current="atividades" />

      {activities.length > 0 ? (
        <section aria-labelledby="resumo-atividades" className="mb-6 max-w-3xl print:hidden">
          <h2 id="resumo-atividades" className="sr-only">Resumo das atividades</h2>
          <DataBoard className="sm:grid-cols-2">
            <DataCard title="Situação das atividades" hint={`${activities.length} ${activities.length === 1 ? "atividade preparada" : "atividades preparadas"} para este estudante.`}>
              <StackedBar segments={statusSplit} />
            </DataCard>
            <DataCard title="Onde acontecem">
              <BarList rows={contextRows} />
            </DataCard>
          </DataBoard>
        </section>
      ) : null}

      <Card className="mb-6 max-w-3xl print:hidden">
        <SectionTitle>Atividade ou prova da turma</SectionTitle>
        <Steps
          label="Como adaptar a folha da turma"
          className="mb-3"
          items={[
            { icon: FileUp, label: "Foto, PDF ou texto" },
            { icon: Wand2, label: "A plataforma adapta" },
            { icon: FilePen, label: "Você revisa" },
          ]}
        />
        <Assurances className="mb-5" label="Na prova" items={[{ icon: ShieldCheck, text: "Prova mantém o que é avaliado" }]} />
        <Link href={`/estudantes/${id}/atividades/adaptar`} className={BUTTON_CLS.primary}><FileUp size={16} aria-hidden /> Adaptar a atividade da turma</Link>
        {adapted.length ? (
          <ul className="mt-5 grid gap-2">
            {adapted.map((task) => (
              <li key={task.id}>
                <Link href={`/estudantes/${id}/atividades/adaptadas/${task.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted/60 px-4 py-2.5 text-sm hover:bg-brand-soft">
                  <span className="min-w-0 font-medium text-ink">{task.kind === "prova" ? "Prova" : "Atividade"}: {task.title}</span>
                  <span className="text-sm text-ink-soft">{labelOf(ADAPTED_TASK_STATUS, task.status)} · {formatDate(task.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card className="mb-6 max-w-3xl border-brand/30">
        <SectionTitle>Preparar uma atividade</SectionTitle>
        {!profile ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink-soft">Primeiro, registre como o estudante aprende.</p>
            <Link href={`/estudantes/${id}/perfil`} className={BUTTON_CLS.primary}>Contar como aprende <ArrowRight size={16} aria-hidden /></Link>
          </div>
        ) : objectives.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink-soft">O plano precisa de pelo menos um objetivo ativo.</p>
            <Link href={`/estudantes/${id}/ppi`} className={BUTTON_CLS.primary}>Definir um objetivo no plano <ArrowRight size={16} aria-hidden /></Link>
          </div>
        ) : (
          <>
          <ConsentNote show={consentMissing} />
          <ActionForm action={generate} className="grid min-w-0 gap-4 sm:grid-cols-2 [&>[role=alert]]:col-span-full">
            <div className="min-w-0">
              <label htmlFor="objectiveId" className={labelCls}>1. Escolha um objetivo</label>
              <select id="objectiveId" name="objectiveId" className={inputCls}>
                {objectives.map((o) => <option key={o.id} value={o.id}>{o.action}</option>)}
              </select>
            </div>
            <ChoiceField name="lessonTopic" label="2. O que a turma vai estudar?" options={LESSON_TOPIC_OPTIONS} placeholder="Escolha um conteúdo (opcional)" otherPlaceholder="Ex.: sistema solar" />
            {imagesOn ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-paper p-3 text-sm sm:col-span-2 has-checked:border-brand has-checked:bg-brand-soft/40">
                <input type="checkbox" name={GENERATE_IMAGES_FIELD} className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" />
                <span>
                  <span className="flex items-center gap-1.5 font-medium text-ink"><ImagePlus size={15} aria-hidden /> Criar também uma sequência visual dos passos para cada atividade</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">Pictogramas pela IA de imagens, sem dado pessoal. Cerca de 1 minuto a mais.</span>
                </span>
              </label>
            ) : null}
            <div className="sm:col-span-2">
              <PendingButton className={BUTTON_CLS.primary} pendingText={aiOn ? "Os agentes da sala comum, do AEE e da família estão preparando as atividades, e o revisor vai conferir." : "Preparando as sugestões…"} wait={aiOn ? "atividades" : undefined} imagesField={GENERATE_IMAGES_FIELD}>
                <Wand2 size={16} aria-hidden /> Preparar 3 sugestões
              </PendingButton>
              <p className="mt-4 mb-2 text-sm text-ink-soft">{aiOn ? "Três agentes de IA trabalham ao mesmo tempo." : "Sugestões montadas pelas regras da plataforma, sem IA."}</p>
              <Steps
                label="Como as sugestões são feitas"
                items={[
                  { icon: Wand2, label: "Sala comum, AEE e casa" },
                  ...(aiOn ? [{ icon: ShieldCheck, label: "Revisor confere as regras" }] : []),
                  { icon: CircleCheck, label: "Você escolhe" },
                ]}
              />
            </div>
          </ActionForm>
          </>
        )}
        <AIDisclaimer />
      </Card>

      {suggested.length > 0 ? (
        <section className="mb-8 max-w-3xl">
          <SectionHeading>Sugestões para você avaliar</SectionHeading>
          <div className="space-y-4">
            {suggested.map((a) => <ActivityCardView key={a.id} activity={a} studentId={id} imagesOn={imagesOn} notice={noticeFor(a.id)} />)}
          </div>
        </section>
      ) : null}

      <section className="max-w-3xl">
        <SectionHeading>Atividades que você já avaliou</SectionHeading>
        {others.length === 0 ? (
          <EmptyState title="Nenhuma atividade avaliada ainda" hint="As que você usar ou rejeitar ficam aqui." />
        ) : (
          <div className="space-y-4">
            {others.map((a) => (
              <div key={a.id}>
                <ActivityCardView activity={a} studentId={id} imagesOn={imagesOn} notice={noticeFor(a.id)} />
                <p className="mt-2 pl-1 text-sm text-ink-soft">Criada em {formatDate(a.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

