import type { Problem } from "./user-error.ts";
import { SUPPORT_LEVELS, clampSupport } from "./scale.ts";

/**
 * Revisão do plano guiada: cada objetivo aberto recebe uma escolha (manter, ajustar ou alcançado),
 * o resumo sai montado dessas escolhas, e o plano seguinte já traz os que ficaram abertos.
 */
export const REVIEW_CHOICES = ["manter", "ajustar", "alcancado"] as const;
export type ReviewChoice = (typeof REVIEW_CHOICES)[number];

export const REVIEW_CHOICE: Record<ReviewChoice, { label: string; status: string }> = {
  manter: { label: "Manter", status: "ativo" },
  ajustar: { label: "Ajustar", status: "em_revisao" },
  alcancado: { label: "Alcançado", status: "alcancado" },
};

export const REVIEW_PROBLEM = {
  choice: "Escolha manter, ajustar ou alcançado para cada objetivo.",
  summary: "Conte o que a equipe decidiu na revisão.",
} as const;

const OPEN = new Set(["ativo", "em_revisao"]);

export const openObjectives = <T extends { status: string }>(objectives: readonly T[]): T[] => objectives.filter((objective) => OPEN.has(objective.status));

export const reviewField = (objectiveId: string) => `decisao-${objectiveId}`;

/** A escolha que já vem marcada: a que reflete onde o objetivo está. */
export const reviewChoiceOf = (status: string): ReviewChoice => (status === "em_revisao" ? "ajustar" : "manter");

const supportLabel = (level: number) => SUPPORT_LEVELS[clampSupport(level)].label;

/** Onde o objetivo está, para a equipe decidir: o último degrau registrado e a meta (menos apoio é número menor). */
export function reviewReading(latest: number | null, target: number): { reached: boolean; text: string } {
  if (latest === null) return { reached: false, text: "Ainda sem registro de aula." };
  if (latest <= target) return { reached: true, text: `Os registros mostram a meta alcançada (${supportLabel(latest)}).` };
  return { reached: false, text: `Último registro: ${supportLabel(latest)} · meta: ${supportLabel(target)}.` };
}

export type ReviewDecision = { id: string; action: string; choice: ReviewChoice };

export function reviewDecisions(open: readonly { id: string; action: string }[], read: (name: string) => string | null): { decisions: ReviewDecision[]; problems: Problem[] } {
  const decisions: ReviewDecision[] = [];
  const problems: Problem[] = [];
  for (const objective of open) {
    const choice = REVIEW_CHOICES.find((item) => item === read(reviewField(objective.id)));
    if (choice) decisions.push({ id: objective.id, action: objective.action, choice });
    else problems.push({ field: reviewField(objective.id), message: REVIEW_PROBLEM.choice });
  }
  return { decisions, problems };
}

const LINE: Record<ReviewChoice, [one: string, many: string]> = {
  manter: ["Mantido", "Mantidos"],
  ajustar: ["Para ajustar", "Para ajustar"],
  alcancado: ["Alcançado", "Alcançados"],
};

export function reviewSummaryText(decisions: readonly { action: string; choice: ReviewChoice }[], notes: string): string {
  const lines = REVIEW_CHOICES.flatMap((choice) => {
    const actions = decisions.filter((decision) => decision.choice === choice).map((decision) => decision.action.trim());
    return actions.length ? [`${LINE[choice][actions.length === 1 ? 0 : 1]}: ${actions.join("; ")}.`] : [];
  });
  const extra = notes.trim();
  return [lines.join("\n"), extra].filter(Boolean).join("\n\n");
}

/** Os objetivos abertos do plano encerrado, para o plano seguinte: os ativos (mantidos) já marcados. */
export const carriedObjectives = <T extends { status: string }>(objectives: readonly T[]): (T & { checked: boolean })[] =>
  openObjectives(objectives).map((objective) => ({ ...objective, checked: objective.status === "ativo" }));

type CarriedSource = {
  action: string;
  condition: string;
  criterion: string;
  dimension: string;
  bnccCode: string | null;
  currentSupport: number;
  targetSupport: number;
  followedBy: string;
  deadlineWeeks: number;
};

/** O objetivo trazido começa do apoio da última aula (se houver), com o mesmo prazo em semanas a contar de agora. */
export const carriedInput = (objective: CarriedSource, latest: number | null) => ({
  action: objective.action,
  condition: objective.condition,
  criterion: objective.criterion,
  dimension: objective.dimension,
  bnccCode: objective.bnccCode ?? "",
  currentSupport: latest ?? objective.currentSupport,
  targetSupport: objective.targetSupport,
  followedBy: objective.followedBy,
  deadlineWeeks: objective.deadlineWeeks,
});
