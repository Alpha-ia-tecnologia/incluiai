import { CircleCheck, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui";
import { formatDate, isoToBr } from "@/lib/dates";
import { decimal, firstName } from "@/lib/format";
import { lessSupport, periodSteps, type ReportData, type ReportObjective } from "@/lib/period-report";
import { OBJECTIVE_STATUS, REPORT_STATUS, labelOf, supportInfo, toneOf } from "@/lib/scale";
import { withoutCodes, withoutSupportCodes } from "@/lib/without-codes";
import { familyAssessmentLine, familyGoalSentence, familyGoalTitle, familyHelp } from "@/lib/family-portal";
import { BnccSkillLine, type BnccAudience } from "@/components/bncc-tag";
import { SupportSteps } from "@/components/viz/support-steps";

function Objective({ objective, audience, name, plain }: { objective: ReportObjective; audience: BnccAudience; name: string; plain: (text: string) => string }) {
  const start = supportInfo(objective.supportStart);
  const end = objective.supportEnd === null ? null : supportInfo(objective.supportEnd);
  // A família lê o objetivo na voz dela, com os degraus e a frase do portal.
  const steps = audience === "familia" ? periodSteps(objective) : null;
  if (steps && objective.action) {
    const title = familyGoalTitle(objective.action, name);
    const sentence = familyGoalSentence(steps);
    return (
      <li className="min-w-0 rounded-2xl border border-line bg-paper p-4 print:break-inside-avoid">
        <h4 className="text-base font-medium leading-snug text-ink">{title}</h4>
        <SupportSteps data={steps} audience="familia" name={title} className="mt-3" />
        {sentence ? <p className="mt-3 text-sm leading-relaxed text-ink">{sentence}</p> : null}
        {objective.bncc ? <div className="mt-1"><BnccSkillLine skill={objective.bncc} audience={audience} /></div> : null}
      </li>
    );
  }
  return (
    <li className="min-w-0 rounded-2xl border border-line bg-paper p-4 print:break-inside-avoid">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{objective.dimension}</Badge>
        <Badge tone={toneOf(OBJECTIVE_STATUS, objective.status)}>{labelOf(OBJECTIVE_STATUS, objective.status)}</Badge>
        {lessSupport(objective) ? <Badge tone="good">Menos apoio no período</Badge> : null}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink">{plain(objective.description)}</p>
      {objective.bncc ? <div className="mt-1"><BnccSkillLine skill={objective.bncc} audience={audience} /></div> : null}
      <p className="mt-2 text-sm text-ink-soft">
        {audience === "familia"
          ? <>No começo do período, fazia <span className="text-ink">{familyHelp(objective.supportStart)}</span>{objective.supportEnd === null ? ". " : <>; no fim, <span className="text-ink">{familyHelp(objective.supportEnd)}</span>. </>}</>
          : end ? <>Apoio de que precisava: <span className="text-ink">{start.label}</span> no começo do período, <span className="text-ink">{end.label}</span> no fim. </> : <>Apoio no começo do período: <span className="text-ink">{start.label}</span>. </>}
        {objective.records ? `${objective.records} ${objective.records === 1 ? "registro de aula" : "registros de aula"} no período.` : "Sem registro de aula no período."}
      </p>
    </li>
  );
}

export function ReportView({ data, opinion, status, validatedByName, validatedAt, showOpinion = true, audience = "equipe", prefix = "relatorio" }: {
  data: ReportData;
  opinion: string;
  status: string;
  validatedByName: string | null;
  validatedAt: Date | null;
  showOpinion?: boolean;
  /** A família lê sem os códigos internos da equipe (escala de apoio e BNCC). */
  audience?: BnccAudience;
  /** Com vários relatórios na mesma página, um por relatório. */
  prefix?: string;
}) {
  // A equipe lê o apoio em palavras e mantém a BNCC; a família, sem nenhum código.
  const plain = audience === "familia" ? withoutCodes : withoutSupportCodes;
  const name = firstName(data.student.name);
  const sessions = data.aee.done + data.aee.absences;
  return (
    <article aria-labelledby={`${prefix}-titulo`} className="grid min-w-0 gap-6">
      <header className="min-w-0">
        <p className="text-sm text-ink-soft">{data.student.school} · {data.student.gradeYear} · {data.student.className}</p>
        <h2 id={`${prefix}-titulo`} className="mt-1 break-words font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Relatório do período: {data.student.name}</h2>
        <p className="mt-1 text-sm text-ink-soft">De {isoToBr(data.period.start)} a {isoToBr(data.period.end)}</p>
        <p className="mt-3">
          {status === "validado"
            ? <Badge tone={REPORT_STATUS.validado.tone}><CircleCheck size={12} aria-hidden /> {REPORT_STATUS.validado.label}{validatedByName ? ` por ${validatedByName}` : ""}{validatedAt ? ` em ${formatDate(validatedAt)}` : ""}</Badge>
            : <Badge tone={REPORT_STATUS.rascunho.tone}><TriangleAlert size={12} aria-hidden /> {REPORT_STATUS.rascunho.label}: a família ainda não vê</Badge>}
        </p>
      </header>

      {data.caseStudy.synthesis || data.caseStudy.needs.length ? (
        <section aria-labelledby={`${prefix}-quem`} className="min-w-0">
          <h3 id={`${prefix}-quem`} className="mb-2 text-base font-medium text-ink">Quem é {name}, pelo estudo de caso</h3>
          {data.caseStudy.synthesis ? <p className="text-sm leading-relaxed text-ink">{plain(data.caseStudy.synthesis)}</p> : null}
          {data.caseStudy.needs.length ? <p className="mt-2 text-sm text-ink-soft"><span className="font-medium text-ink">Apoios necessários:</span> {plain(data.caseStudy.needs.join(", "))}.</p> : null}
        </section>
      ) : null}

      <section aria-labelledby={`${prefix}-objetivos`} className="min-w-0">
        <h3 id={`${prefix}-objetivos`} className="mb-2 text-base font-medium text-ink">Objetivos do plano de ensino</h3>
        {data.objectives.length ? <ul className="grid min-w-0 gap-3">{data.objectives.map((objective, index) => <Objective key={index} objective={objective} audience={audience} name={name} plain={plain} />)}</ul> : <p className="text-sm text-ink-soft">O plano não tinha objetivos neste período.</p>}
      </section>

      {data.assessment?.length ? (
        <section aria-labelledby={`${prefix}-sondagem`} className="min-w-0">
          {audience === "familia" ? (
            <>
              <h3 id={`${prefix}-sondagem`} className="mb-2 text-base font-medium text-ink">Quanta ajuda precisa em cada área</h3>
              <ul className="grid gap-1 text-sm text-ink">
                {data.assessment.map((row) => familyAssessmentLine({ ...row, label: plain(row.label) })).filter(Boolean).map((line) => <li key={line}>{line}.</li>)}
              </ul>
            </>
          ) : (
            <>
              <h3 id={`${prefix}-sondagem`} className="mb-2 text-base font-medium text-ink">Sondagem: apoio médio por área</h3>
              <p className="mb-2 text-sm text-ink-soft">Escala de 0 (independente) a 5 (apoio físico total): menor é melhor.</p>
              <ul className="grid gap-1 text-sm text-ink">
                {data.assessment.map((row) => (
                  <li key={row.label}><span className="font-medium">{row.label}:</span> {row.start !== null && row.end !== null && row.start !== row.end ? `${decimal(row.start)} no começo, ${decimal(row.end)} no fim` : decimal((row.end ?? row.start) as number)}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}

      <section aria-labelledby={`${prefix}-aee`} className="min-w-0">
        <h3 id={`${prefix}-aee`} className="mb-2 text-base font-medium text-ink">Atendimento educacional especializado</h3>
        <p className="text-sm leading-relaxed text-ink">
          {sessions
            ? `${data.aee.done} ${data.aee.done === 1 ? "atendimento realizado" : "atendimentos realizados"}, ${data.aee.absences} ${data.aee.absences === 1 ? "falta" : "faltas"} e ${data.aee.cancelled} ${data.aee.cancelled === 1 ? "cancelamento" : "cancelamentos"} no período.`
            : "Nenhum atendimento do AEE registrado no período."}
        </p>
      </section>

      {data.strategies.length || data.activities.length || data.materials.length ? (
        <section aria-labelledby={`${prefix}-funcionou`} className="grid min-w-0 gap-2">
          <h3 id={`${prefix}-funcionou`} className="text-base font-medium text-ink">O que funcionou e o que foi usado</h3>
          {data.strategies.length ? <p className="text-sm text-ink"><span className="font-medium">O que mais ajudou:</span> {plain(data.strategies.join(", "))}.</p> : null}
          {data.activities.length ? <p className="text-sm text-ink-soft"><span className="font-medium text-ink">Atividades registradas em aula:</span> {plain(data.activities.join("; "))}.</p> : null}
          {data.materials.length ? <p className="text-sm text-ink-soft"><span className="font-medium text-ink">Materiais de apoio aprovados:</span> {plain(data.materials.join("; "))}.</p> : null}
        </section>
      ) : null}

      {data.familyNotes || data.therapistReports ? (
        <section aria-labelledby="relatorio-rede-de-apoio" className="min-w-0">
          <h3 id="relatorio-rede-de-apoio" className="mb-2 text-base font-medium text-ink">Família e rede de apoio</h3>
          <p className="text-sm text-ink">
            {data.familyNotes ? `A família registrou ${data.familyNotes} ${data.familyNotes === 1 ? "observação" : "observações"} de casa. ` : ""}
            {data.therapistReports ? `O terapeuta enviou ${data.therapistReports} ${data.therapistReports === 1 ? "orientação" : "orientações"} à escola.` : ""}
          </p>
        </section>
      ) : null}

      {showOpinion ? (
        <section aria-labelledby={`${prefix}-parecer`} className="min-w-0 rounded-2xl bg-surface-muted/60 p-4 print:break-inside-avoid sm:p-5">
          <h3 id={`${prefix}-parecer`} className="mb-2 text-base font-medium text-ink">Parecer da equipe</h3>
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{plain(opinion) || "O parecer ainda não foi escrito."}</p>
        </section>
      ) : null}
    </article>
  );
}
