import { alertsFor, type ObjectiveTrend } from "./student-alerts.ts";
import { JOURNEY_STEPS, LAST_STEP, STEP, tabOf, type StudentJourneyInput, type StudentNextStep } from "./student-journey.ts";
import { brDay, daysBetween } from "./dates.ts";
import { plural } from "./format.ts";

// A situação de cada estudante em poucas palavras, para a lista: o que pede
// atenção vem primeiro, depois o que está em andamento, o que falta fazer e o que
// está em dia. Os tipos são os mesmos do selo de situação (ícone, texto e cor
// juntos). A etapa aparece ao lado, na coluna Etapa: aqui não se repete o nome dela.
export type SituationKind = "late" | "warn" | "doing" | "todo" | "done" | "off";
export type SituationGroup = "atencao" | "afazer" | "emdia" | "inativo";

/** rank: a ordem dos tipos (0 é o mais urgente); weight: dentro do mesmo tipo, maior é mais urgente (dias de atraso). */
export type StudentSituation = { kind: SituationKind; label: string; group: SituationGroup; rank: number; weight: number };

const RANK: Record<SituationKind, number> = { late: 0, warn: 1, doing: 2, todo: 3, done: 4, off: 5 };
const GROUP: Record<SituationKind, SituationGroup> = { late: "atencao", warn: "atencao", doing: "afazer", todo: "afazer", done: "emdia", off: "inativo" };

export const SITUATION_FILTERS = [
  { value: "atencao", label: "Pedem atenção" },
  { value: "afazer", label: "A fazer" },
  { value: "emdia", label: "Em dia" },
  { value: "inativo", label: "Encerrados" },
] as const;

const STUDENT_STATUS: Record<string, string> = { transferido: "Transferido", inativo: "Encerrado" };

const situation = (kind: SituationKind, label: string, weight = 0): StudentSituation => ({ kind, label, group: GROUP[kind], rank: RANK[kind], weight });

type PlanLike = { status: string; reviewDate: Date; createdAt: Date; objectives: ReadonlyArray<{ status: string }> };
type EntryLike = { date: Date; participation: string; objectiveId?: string | null };

export function studentSituation(input: {
  status: string;
  facts: StudentJourneyInput;
  next: StudentNextStep;
  plans: ReadonlyArray<PlanLike>;
  entries: ReadonlyArray<EntryLike>;
  trends?: ReadonlyArray<ObjectiveTrend>;
  now?: Date;
}): StudentSituation {
  const now = input.now ?? new Date();
  if (input.status !== "ativo") return situation("off", STUDENT_STATUS[input.status] ?? input.status);
  const alerts = alertsFor({ plans: input.plans, entries: input.entries, trends: input.trends, now });
  const alert = (kind: string) => alerts.find((item) => item.kind === kind);
  const daysSince = (date: Date) => daysBetween(brDay(date), brDay(now));
  const gap = alert("sem_registro");
  if (gap) return situation("late", `${daysSince(gap.since)} dias sem registro`, daysSince(gap.since));
  const overdue = alert("plano_vencido");
  if (overdue) return situation("late", "Revisão do plano vencida", daysSince(overdue.since));
  if (alert("queda_participacao")) return situation("warn", "Queda de participação");
  if (alert("tendencia")) return situation("warn", "Evolução pede atenção");
  const { facts, next } = input;
  if (next.step === STEP.estudo && facts.caseStudy === "rascunho") return situation("doing", "Em andamento");
  if (next.step === STEP.plano && facts.hasPlan) return situation("todo", "Objetivo a definir");
  if (next.step < LAST_STEP || !facts.hasDiary) return situation("todo", "A fazer");
  return situation("done", "Em dia");
}

/**
 * Os próximos passos da ficha, do mais urgente ao da trilha, um por aba: o registro
 * atrasado e a revisão vencida vêm antes, na mesma ordem da situação e como nas
 * Pendências do Início. O primeiro é o botão principal da ficha e a ação da linha na lista.
 */
export function nextActions(input: { facts: StudentJourneyInput; next: StudentNextStep; plans: ReadonlyArray<PlanLike>; entries: ReadonlyArray<EntryLike>; now?: Date }): StudentNextStep[] {
  const now = input.now ?? new Date();
  const base = `/estudantes/${input.facts.id}`;
  const daysSince = (date: Date) => daysBetween(brDay(date), brDay(now));
  const alerts = alertsFor({ plans: input.plans, entries: input.entries, now });
  const urgent: StudentNextStep[] = [];
  const gap = alerts.find((alert) => alert.kind === "sem_registro");
  if (gap) {
    urgent.push({
      href: `${base}/diario`,
      label: "Registrar como foi a aula",
      short: "Registrar aula",
      description: `Faz ${daysSince(gap.since)} dias sem registro: conte como foram as últimas aulas para retomar o acompanhamento.`,
      step: STEP.registro,
    });
  }
  const overdue = alerts.find((alert) => alert.kind === "plano_vencido");
  if (overdue) {
    urgent.push({
      href: `${base}/ppi#revisao`,
      label: "Revisar o plano",
      short: "Revisar plano",
      description: `A revisão do plano venceu há ${plural(daysSince(overdue.since), "dia", "dias")}: veja com a equipe o que funcionou e ajuste os objetivos ou os prazos.`,
      step: STEP.plano,
    });
  }
  return [...urgent, input.next].filter((action, index, all) => all.findIndex((other) => tabOf(other.href) === tabOf(action.href)) === index);
}

/** Em que etapa da trilha o estudante está: a do próximo passo ou, na rotina de registros, Evolução. */
export function journeyStage(facts: StudentJourneyInput, next: StudentNextStep): { key: string; label: string; position: number; done: boolean[] } {
  const done = JOURNEY_STEPS.map((step) => step.done(facts));
  const inRoutine = next.step === LAST_STEP && facts.hasDiary;
  if (inRoutine) return { key: "evolucao", label: "Evolução", position: LAST_STEP + 1, done: [...done, true] };
  const step = JOURNEY_STEPS[next.step - 1];
  return { key: step.key, label: step.label, position: next.step, done: [...done, false] };
}

export const STAGE_FILTERS = [...JOURNEY_STEPS.map((step) => ({ value: step.key as string, label: step.label })), { value: "evolucao", label: "Evolução" }];

export const compareSituation = (a: StudentSituation, b: StudentSituation) => a.rank - b.rank || b.weight - a.weight;

/** A marca de cada aba da trilha na ficha: feito, próximo passo ou o alerta daquela parte. */
export type TabMark = { kind: "done" | "doing" | "warn" | "late"; label: string };

export function trailMarks(input: { facts: StudentJourneyInput; next: StudentNextStep; plans: ReadonlyArray<PlanLike>; entries: ReadonlyArray<EntryLike>; now?: Date }): Record<string, TabMark> {
  const { facts, next } = input;
  const marks: Record<string, TabMark> = {};
  for (const step of JOURNEY_STEPS) if (step.done(facts)) marks[step.path] = { kind: "done", label: "feito" };
  if (!(next.step === LAST_STEP && facts.hasDiary)) marks[JOURNEY_STEPS[next.step - 1].path] = { kind: "doing", label: "próximo passo" };
  const alerts = alertsFor({ plans: input.plans, entries: input.entries, now: input.now ?? new Date() });
  if (alerts.some((alert) => alert.kind === "plano_vencido")) marks.ppi = { kind: "late", label: "revisão vencida" };
  if (alerts.some((alert) => alert.kind === "sem_registro")) marks.diario = { kind: "late", label: "registro atrasado" };
  return marks;
}
