import Image from "next/image";
import Link from "next/link";
import { Accessibility, CircleCheck, Clock, House, Lightbulb, Printer, Scissors, Target, Trash2, TriangleAlert, Users } from "lucide-react";
import { approveMaterial, deleteMaterial } from "@/actions/materials";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { BUTTON_CLS } from "@/components/form-styles";
import { parseJson } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { MATERIAL_KIND_LABEL, normalizeMaterialContent, type MaterialActivity, type MaterialKind, MAX_MATERIAL_IMAGES, materialImageUrl } from "@/lib/material-content";
import { CONTEXTS, MATERIAL_STATUS, labelOf, toneOf } from "@/lib/scale";
import type { TraceStep } from "@/lib/agents/types";
import { cardPictogram } from "@/lib/pictograms";
import { withoutCodes, withoutSupportCodes } from "@/lib/without-codes";
import { MaterialImagesButton, SendActivityButton } from "./material-actions";
import { Pictogram } from "./pictogram";
import { ReadAloud } from "@/components/read-aloud";

export type MaterialRow = {
  id: string;
  kind: string;
  title: string;
  content: string;
  source: string;
  topic: string | null;
  context: string | null;
  status: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  familyOpenedAt?: Date | null;
  trace: string | null;
  createdAt: Date;
  images: { cardIndex: number; altText: string; createdAt: Date }[];
};

export function MaterialStatusBadge({ approved }: { approved: boolean }) {
  const status = MATERIAL_STATUS[approved ? "aprovado" : "sugerido"];
  return <Badge tone={status.tone}>{approved ? <CircleCheck size={12} aria-hidden /> : null} {status.label}</Badge>;
}

function ActivityCard({ activity, index, studentId, materialId, printMode, canEdit, approved }: { activity: MaterialActivity; index: number; studentId: string; materialId: string; printMode: boolean; canEdit: boolean; approved: boolean }) {
  const ContextIcon = activity.context === "casa" ? House : activity.context === "sala_comum" ? Users : Target;
  return (
    <li className="min-w-0 rounded-2xl border border-line bg-paper p-4 print:break-inside-avoid sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={toneOf(CONTEXTS, activity.context)}><ContextIcon size={12} aria-hidden /> {labelOf(CONTEXTS, activity.context)}</Badge>
        <Badge tone="neutral"><Clock size={12} aria-hidden /> {activity.durationMinutes} min</Badge>
      </div>
      <h3 className="mt-2 font-display text-xl font-medium text-ink">{index + 1}. {activity.title}</h3>
      {activity.goal ? <p className="mt-1 text-sm text-ink-soft">{activity.goal}</p> : null}
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-soft">Passo a passo</p>
          <ol className="mt-1.5 grid gap-1.5">
            {activity.steps.map((step, stepIndex) => (
              <li key={stepIndex} className="flex gap-2 text-sm text-ink">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-soft tabular-nums text-xs text-brand-strong">{stepIndex + 1}</span>
                <span className="min-w-0 pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          {activity.materials.length ? <p className="mt-3 text-sm text-ink-soft"><span className="font-medium text-ink">Materiais:</span> {activity.materials.join(", ")}</p> : null}
          {activity.classParticipation ? <p className="mt-2 text-sm text-ink-soft"><span className="font-medium text-ink">A turma participa assim:</span> {activity.classParticipation}</p> : null}
        </div>
        <div className="grid min-w-0 content-start gap-3">
          {activity.responseForms.length ? (
            <div>
              <p className="text-sm font-medium text-ink-soft">Pode responder</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">{activity.responseForms.map((form) => <li key={form} className="rounded-full bg-sky-soft px-2.5 py-1 text-xs text-sky-ink">{form}</li>)}</ul>
            </div>
          ) : null}
          <div>
            <p className="text-sm font-medium text-ink-soft">Escada de apoio</p>
            <dl className="mt-1.5 grid gap-1.5 text-sm">
              <div className="rounded-lg bg-amber-soft/60 px-2.5 py-1.5"><dt className="text-sm font-medium text-amber">Se ficar difícil</dt><dd className="text-ink">{withoutSupportCodes(activity.supportBelow)}</dd></div>
              <div className="rounded-lg bg-brand-soft/60 px-2.5 py-1.5"><dt className="text-sm font-medium text-brand-strong">Apoio de hoje</dt><dd className="text-ink">{withoutSupportCodes(activity.supportTarget)}</dd></div>
              <div className="rounded-lg bg-green-soft/70 px-2.5 py-1.5"><dt className="text-sm font-medium text-green">Quando estiver pronto</dt><dd className="text-ink">{activity.supportAbove}</dd></div>
            </dl>
          </div>
        </div>
      </div>
      <dl className="mt-3 grid min-w-0 gap-2 border-t border-line pt-3 text-sm sm:grid-cols-2">
        <div className="min-w-0"><dt className="font-medium text-ink">Deu certo quando</dt><dd className="text-ink-soft">{activity.successCriterion}</dd></div>
        <div className="min-w-0"><dt className="font-medium text-ink">Se não der certo</dt><dd className="text-ink-soft">{activity.planB}</dd></div>
        {activity.record ? <div className="min-w-0 sm:col-span-2"><dt className="font-medium text-ink">O que registrar depois</dt><dd className="text-ink-soft">{activity.record}</dd></div> : null}
      </dl>
      {canEdit && !printMode ? <div className="mt-3"><SendActivityButton studentId={studentId} materialId={materialId} index={index} title={activity.title} approved={approved} /></div> : null}
    </li>
  );
}

export function MaterialView({ studentId, material, objective, imagesOn, printMode = false, canEdit = true, printHref }: { studentId: string; material: MaterialRow; objective: string | null; imagesOn: boolean; printMode?: boolean; canEdit?: boolean; printHref?: string | null }) {
  const actions = canEdit && !printMode;
  const content = normalizeMaterialContent(parseJson<unknown>(material.content, {}));
  const trace = parseJson<TraceStep[]>(material.trace, []);
  const images = new Map(material.images.map((image) => [image.cardIndex, image]));
  const missingImages = content.cards.slice(0, MAX_MATERIAL_IMAGES).filter((_, index) => !images.has(index)).length;
  const approved = material.status === "aprovado";
  const kindLabel = MATERIAL_KIND_LABEL[material.kind as MaterialKind] ?? material.kind;
  const approve = approveMaterial.bind(null, studentId, material.id);
  const remove = deleteMaterial.bind(null, studentId, material.id);
  const story = material.kind === "historia_social";

  return (
    <article id={`material-${material.id}`} aria-labelledby={`material-${material.id}-titulo`} className="min-w-0 scroll-mt-24 rounded-2xl border border-line bg-paper-raised p-4 shadow-e1 print:border-0 print:shadow-none sm:p-6">
      {!approved ? (
        <p className={`mb-4 flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${printMode ? "border-2 border-amber font-medium text-amber" : "bg-amber-soft text-amber"}`}>
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
          {printMode ? "SUGESTÃO — material ainda não aprovado pela equipe para uso pedagógico." : "Sugestão: revise o conteúdo e aprove antes de usar com o estudante."}
        </p>
      ) : null}

      <header className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="info">{kindLabel}</Badge>
            <MaterialStatusBadge approved={approved} />
            <Badge tone="neutral">{material.source === "ia" ? "Criado com IA" : "Criado pelas regras"}</Badge>
            {material.context ? <Badge tone={toneOf(CONTEXTS, material.context)}>{labelOf(CONTEXTS, material.context)}</Badge> : null}
          </div>
          <h2 id={`material-${material.id}-titulo`} className="mt-2 break-words font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">{material.title}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Criado em {formatDate(material.createdAt)}
            {material.topic ? ` · situação: ${material.topic}` : ""}
            {approved && material.approvedBy ? ` · aprovado por ${material.approvedBy}${material.approvedAt ? ` em ${formatDate(material.approvedAt)}` : ""}` : ""}
            {canEdit && material.familyOpenedAt ? ` · aberto pela família em ${formatDate(material.familyOpenedAt)}` : ""}
          </p>
          {objective ? <p className="mt-1 text-sm text-ink-soft"><span className="font-medium text-ink">Objetivo do plano:</span> {withoutSupportCodes(objective)}</p> : null}
        </div>
        {!printMode ? (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <ReadAloud targetId={`material-${material.id}`} label="Ouvir o material" />
            {actions && !approved ? (
              <ActionForm action={approve}>
                <button type="submit" className={BUTTON_CLS.primary}>
                  <CircleCheck size={16} aria-hidden /> Aprovar para uso
                </button>
              </ActionForm>
            ) : null}
            {printHref === null ? null : (
              <Link href={printHref ?? `/estudantes/${studentId}/materiais/${material.id}/imprimir`} className={BUTTON_CLS.quiet}>
                <Printer size={16} aria-hidden /> Imprimir<span className="sr-only">: {material.title}</span>
              </Link>
            )}
            {actions ? <ActionForm action={remove}>
              <button type="submit" aria-label={`Excluir material: ${material.title}`} className={BUTTON_CLS.danger}>
                <Trash2 size={16} aria-hidden /> Excluir
              </button>
            </ActionForm> : null}
          </div>
        ) : null}
      </header>

      {content.purpose ? <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink"><span className="font-medium">Para que serve:</span> {content.purpose}</p> : null}
      {content.intro ? <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft"><span className="font-medium text-ink">Como apresentar:</span> {content.intro}</p> : null}

      {content.reviewNotes.length && !approved ? (
        <div className="mt-4 rounded-xl border border-amber/20 bg-amber-soft/50 p-3 text-sm text-amber print:hidden">
          <p className="font-medium">Confira antes de aprovar</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{content.reviewNotes.map((note) => <li key={note}>{note}</li>)}</ul>
        </div>
      ) : null}

      <section aria-label="Cartões do material" className="mt-5">
        <ol className={`grid min-w-0 gap-3 ${story ? "sm:grid-cols-2" : printMode ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`}>
          {content.cards.map((card, index) => (
            <li key={index} className={`relative flex min-w-0 flex-col items-center rounded-2xl border bg-paper p-3 text-center print:break-inside-avoid ${printMode ? "border-dashed border-ink/40" : "border-line"}`}>
              <span aria-hidden className="absolute left-2 top-2 flex size-6 items-center justify-center rounded-full border border-line bg-paper-raised tabular-nums text-xs text-brand-strong">{index + 1}</span>
              {images.has(index) ? (
                <Image src={materialImageUrl(material.id, index, images.get(index)!.createdAt)} alt={images.get(index)!.altText || card.alt} width={1024} height={1024} unoptimized className="aspect-square h-auto w-full max-w-44 rounded-xl bg-white object-contain" />
              ) : (
                <span className="block w-full max-w-44">
                  <Pictogram pictogram={cardPictogram(card)} />
                  <span className="sr-only">Sem imagem. Descrição do pictograma: {card.visual}</span>
                </span>
              )}
              <span className={`mt-2 font-medium text-ink ${printMode ? "text-xl" : "text-sm"} ${story ? "text-left" : ""}`}>{card.label}</span>
              {card.caption ? <span className="mt-0.5 text-sm text-ink-soft">{card.caption}</span> : null}
            </li>
          ))}
        </ol>
        {actions && imagesOn && missingImages > 0 ? <div className="mt-3"><MaterialImagesButton studentId={studentId} materialId={material.id} missing={missingImages} /></div> : null}
      </section>

      {content.activities.length ? (
        <details open className="group mt-6 print:break-before-page" >
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-display text-xl font-medium text-ink">
            Atividades para aplicar ({content.activities.length})
          </summary>
          <p className="mb-3 text-sm text-ink-soft">Propostas adaptadas ao perfil. Leve para Atividades a que for usar: ela segue o caminho de sempre (aceitar, aplicar e registrar a aula).</p>
          <ol className="grid min-w-0 gap-3">
            {content.activities.map((activity, index) => <ActivityCard key={index} activity={activity} index={index} studentId={studentId} materialId={material.id} printMode={printMode} canEdit={canEdit} approved={approved} />)}
          </ol>
        </details>
      ) : null}

      <div className="mt-6 grid min-w-0 gap-4 md:grid-cols-2">
        {content.preparation.length ? (
          <section className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid">
            <h3 className="flex items-center gap-2 text-sm font-medium text-ink"><Scissors size={16} aria-hidden /> Como preparar</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-soft">{content.preparation.map((item) => <li key={item}>{item}</li>)}</ol>
          </section>
        ) : null}
        {content.howToUse.length ? (
          <section className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid">
            <h3 className="flex items-center gap-2 text-sm font-medium text-ink"><Lightbulb size={16} aria-hidden /> Como usar</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">{content.howToUse.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ) : null}
        {content.adaptations.length ? (
          <section className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid">
            <h3 className="flex items-center gap-2 text-sm font-medium text-ink"><Target size={16} aria-hidden /> Por que assim</h3>
            <ul className="mt-2 grid gap-2 text-sm">
              {content.adaptations.map((item) => (
                <li key={item.text}><span className="text-ink">{item.text}</span><span className="block text-sm text-ink-soft">{item.basis}</span></li>
              ))}
            </ul>
          </section>
        ) : null}
        {content.accessibility.length ? (
          <section className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid">
            <h3 className="flex items-center gap-2 text-sm font-medium text-ink"><Accessibility size={16} aria-hidden /> Acessibilidade</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">{content.accessibility.map((item) => <li key={item} className="rounded-full bg-paper-raised px-2.5 py-1 text-xs text-ink">{item}</li>)}</ul>
          </section>
        ) : null}
        {content.familyTip ? (
          <section className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid">
            <h3 className="flex items-center gap-2 text-sm font-medium text-ink"><House size={16} aria-hidden /> Para a família</h3>
            <p className="mt-2 text-sm text-ink-soft">{withoutCodes(content.familyTip)}</p>
          </section>
        ) : null}
      </div>

      {!printMode && canEdit && trace.length ? (
        <details className="mt-4 print:hidden">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand-strong">Como este material foi feito</summary>
          <ul className="mt-1 grid gap-1 text-sm text-ink-soft">{trace.map((step, index) => <li key={index}><span className="font-medium text-ink">{step.agent}:</span> {step.summary}</li>)}</ul>
        </details>
      ) : null}
    </article>
  );
}

