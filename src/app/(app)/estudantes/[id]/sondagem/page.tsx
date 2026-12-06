import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, Lightbulb, RotateCcw, ShieldCheck, TrendingUp } from "lucide-react";
import { Assurances, HowToRead, Steps } from "@/components/explain";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { answersOf } from "@/lib/assessments";
import { ITEMS, REASSESS_WEEKS, compareAreas, objectiveSuggestions, observed, reassessmentDue, referenceLabel, referenceYear, AREA_LABEL } from "@/lib/assessment";
import { supportInfo } from "@/lib/scale";
import { formatDate, formatDateShort, formatTime } from "@/lib/dates";
import { loadDraft } from "@/lib/form-drafts";
import { draftReader } from "@/lib/form-draft";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { PillLink } from "@/components/pill-link";
import { BnccTag } from "@/components/bncc-tag";
import { AreaComparison } from "@/components/assessment/area-comparison";
import { linkCls, buttonCls, BUTTON_CLS } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { assessmentObjectiveHref } from "@/lib/search-params";

export const metadata: Metadata = { title: "Sondagem" };

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const prisma = await db();
  const { id } = await params;
  const { can, user } = await requireStudentPage(id, "Sondagem");
  const team = can.edit;
  const [assessments, draft] = await Promise.all([
    prisma.assessment.findMany({ where: { studentId: id }, orderBy: { appliedAt: "asc" } }),
    team ? loadDraft(user, id, "sondagem") : Promise.resolve(null),
  ]);
  const baseline = assessments[0];
  const latest = assessments.at(-1);
  const applyHref = `/estudantes/${id}/sondagem/aplicar`;
  // Começada e não salva (rascunho automático de quem aplica): o caminho é continuar, não recomeçar.
  const marked = draft ? ITEMS.filter((item) => /^[0-5]$/.test(draftReader(draft.fields).get(`item-${item.id}`) ?? "")).length : 0;
  const ongoing = draft ? (
    <section data-sondagem-andamento aria-labelledby="sondagem-andamento" className="mb-6 flex max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-line bg-paper-raised px-5 py-4">
      <div className="min-w-0">
        <h3 id="sondagem-andamento" className="text-base font-semibold text-ink">Sondagem em andamento</h3>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
          {marked} {marked === 1 ? "item marcado" : "itens marcados"}, guardados em {formatDateShort(draft.updatedAt)} às {formatTime(draft.updatedAt)}. Ainda não foi salva.
        </p>
      </div>
      <Link href={applyHref} className={`${BUTTON_CLS.primary} shrink-0`}>Continuar a sondagem <ArrowRight size={16} aria-hidden /></Link>
    </section>
  ) : null;
  const apply = team && !draft ? <Link href={applyHref} className={BUTTON_CLS.primary}><ClipboardCheck size={16} aria-hidden /> {baseline ? "Aplicar a reavaliação" : "Aplicar a linha de base"}</Link> : undefined;

  if (!baseline || !latest) {
    return (
      <>
        <PageHeader level={2} title="Sondagem" actions={<div className="flex flex-wrap items-center gap-2"><PillLink slug="sondagem" />{apply}</div>} />
        {ongoing}
        <Card className="max-w-3xl">
          <p className="mb-4 text-sm font-medium text-ink">Ainda não há sondagem.</p>
          <Steps
            label="Como a sondagem acompanha o estudante"
            items={[
              { icon: ClipboardCheck, label: "Linha de base após o estudo de caso" },
              { icon: RotateCcw, label: `Reaplique a cada ${REASSESS_WEEKS} semanas` },
              { icon: TrendingUp, label: "Veja a evolução por área" },
            ]}
          />
        </Card>
      </>
    );
  }
  const first = answersOf(baseline.answers);
  const last = answersOf(latest.answers);
  const due = reassessmentDue(latest.appliedAt);
  const suggestions = objectiveSuggestions(last);
  // Com plano ativo, cada sugestão vira objetivo pronto; sem plano, o caminho é criar o plano.
  const activePlan = team && suggestions.length ? await prisma.plan.findFirst({ where: { studentId: id, status: "ativo" }, select: { id: true } }) : null;
  const CreateIcon = ACTION_ICONS.criar;

  return (
    <>
      <PageHeader level={2} title="Sondagem" actions={<div className="flex flex-wrap items-center gap-2"><PillLink slug="sondagem" />{apply}</div>} />
      {ongoing}
      <div className="grid min-w-0 max-w-3xl gap-6">
        <Assurances label="O que a sondagem não faz" items={[{ icon: ShieldCheck, text: "Não classifica por diagnóstico" }]} />
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          Linha de base em {formatDate(baseline.appliedAt)}{assessments.length > 1 ? `; última aplicação em ${formatDate(latest.appliedAt)}` : ""}.
          {due ? <Badge tone="mid">Reavaliação pendente: mais de {REASSESS_WEEKS} semanas</Badge> : <Badge tone="good">Reavaliação em dia</Badge>}
        </p>
        <Card>
          <SectionTitle>Apoio por área</SectionTitle>
          <HowToRead className="-mt-2 mb-3">Avançar é precisar de menos apoio no mesmo item.</HowToRead>
          <AreaComparison rows={assessments.length > 1 ? compareAreas(first, last) : compareAreas(last, last).map((row) => ({ ...row, start: null, change: null }))} />
        </Card>
        <Card>
          <SectionTitle>Referência na BNCC para planejar</SectionTitle>
          <ul className="grid gap-2 text-sm text-ink">
            {(["leitura_escrita", "matematica"] as const).map((area) => {
              const label = referenceLabel(referenceYear(last, area));
              return <li key={area}><span className="font-medium">{AREA_LABEL[area]}:</span> {label ?? "não observado na última aplicação"}.</li>;
            })}
          </ul>
          <HowToRead className="mt-2">Referência para escolher as habilidades do plano, não nota nem classificação: o maior ano em que todos os itens observados até ele saem com até instrução verbal.</HowToRead>
        </Card>
        {suggestions.length ? (
          <Card>
            <SectionTitle>Sugestões de objetivo</SectionTitle>
            <p className="mb-3 text-sm text-ink-soft">Itens que ainda pedem modelo ou mais apoio.</p>
            <ul className="grid gap-3">
              {suggestions.map((item) => (
                <li key={item.id} className="flex min-w-0 flex-wrap items-start gap-2 rounded-xl bg-surface-muted/60 p-3">
                  <Lightbulb size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-strong" />
                  <span className="min-w-0 flex-1 text-sm text-ink">{item.text} <span className="text-ink-soft">({AREA_LABEL[item.area]}; hoje: {supportInfo(last[item.id] as number).label.toLowerCase()})</span></span>
                  {item.bncc ? <BnccTag code={item.bncc} /> : null}
                  {activePlan ? (
                    <Link href={assessmentObjectiveHref(id, item.id)} className={`${buttonCls("ghost", "sm")} basis-full justify-start sm:basis-auto`}>
                      <CreateIcon size={16} aria-hidden /> Usar como objetivo<span className="sr-only">: {item.text}</span>
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
            {team && !activePlan ? <p className="mt-3 text-sm"><Link href={`/estudantes/${id}/ppi#novo-objetivo`} className={linkCls}>Definir um objetivo no plano</Link></p> : null}
          </Card>
        ) : null}
        <Card>
          <SectionTitle>Aplicações</SectionTitle>
          <ol className="grid gap-2 text-sm">
            {[...assessments].reverse().map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2 last:border-0">
                <span className="text-ink">{item.kind === "linha_de_base" ? "Linha de base" : "Reavaliação"} · {formatDate(item.appliedAt)} · {item.appliedByName}</span>
                <span className="text-ink-soft">{observed(answersOf(item.answers)).length} de {ITEMS.length} itens observados</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
