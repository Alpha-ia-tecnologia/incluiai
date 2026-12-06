import { DAY_MS, addDays, brDay, dayFromInput, daysBetween, formatDateShort } from "./dates.ts";
import { reviewDeadline, type ReviewDeadline } from "./plan-lifecycle.ts";

/**
 * Até quando trabalhar um objetivo: a data-limite marcada (`dueAt`) ou, nos objetivos de antes dela,
 * o início mais as semanas do prazo. O selo segue o da revisão do plano: perto (até 14 dias), hoje e vencido.
 */
type DueSource = { createdAt: Date; deadlineWeeks: number; dueAt: Date | null };

export const dueFromWeeks = (weeks: number, now: Date = new Date()): Date => dayFromInput(addDays(brDay(now), weeks * 7))!;

export const objectiveDue = (objective: DueSource): Date => objective.dueAt ?? dueFromWeeks(objective.deadlineWeeks, objective.createdAt);

export function objectiveDeadline(objective: DueSource, now: Date = new Date()): ReviewDeadline & { label: string } {
  const due = objectiveDue(objective);
  const { state, days } = reviewDeadline(due, now);
  const label = state === "vencida" ? `venceu há ${days} ${days === 1 ? "dia" : "dias"}`
    : state === "hoje" ? "vence hoje"
      : state === "em_breve" ? (days === 1 ? "vence amanhã" : `vence em ${days} dias`)
        : `até ${formatDateShort(due)}`;
  return { state, days, label };
}

export const OBJECTIVE_DUE_MAX_DAYS = 366;
export const OBJECTIVE_DUE_PROBLEM = {
  missing: "Escolha até quando trabalhar o objetivo.",
  past: "A data-limite precisa ser depois de hoje.",
  far: "Marque a data-limite para daqui a no máximo um ano.",
} as const;

export function objectiveDueProblem(due: Date, now: Date = new Date()): string | null {
  if (Number.isNaN(due.getTime())) return OBJECTIVE_DUE_PROBLEM.missing;
  if (brDay(due) <= brDay(now)) return OBJECTIVE_DUE_PROBLEM.past;
  if (due.getTime() - now.getTime() > OBJECTIVE_DUE_MAX_DAYS * DAY_MS) return OBJECTIVE_DUE_PROBLEM.far;
  return null;
}

/** As semanas da frase do objetivo ("ao longo de N semanas"), do início até a data-limite. */
export const weeksUntil = (start: Date, due: Date): number => Math.max(1, Math.ceil(daysBetween(brDay(start), brDay(due)) / 7));
