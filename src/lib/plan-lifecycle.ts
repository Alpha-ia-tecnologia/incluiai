import { DAY_MS, addDays, brDay, daysUntil } from "./dates.ts";

export const REVIEW_WEEKS = 12;

export function reviewOnTime(reviewedAt: Date, dueDate: Date): boolean {
  return brDay(reviewedAt) <= brDay(dueDate);
}

// Até 14 dias antes a revisão está perto (âmbar); depois do dia marcado, vencida (coral).
export const REVIEW_SOON_DAYS = 14;
export type ReviewDeadline = { state: "no_prazo" | "em_breve" | "hoje" | "vencida"; days: number };
export function reviewDeadline(reviewDate: Date, now: Date = new Date()): ReviewDeadline {
  const left = daysUntil(reviewDate, now);
  if (left < 0) return { state: "vencida", days: -left };
  if (left === 0) return { state: "hoje", days: 0 };
  return { state: left <= REVIEW_SOON_DAYS ? "em_breve" : "no_prazo", days: left };
}

export const MAX_REVIEW_DAYS = 366;
export function nextReviewProblem(next: Date, now: Date = new Date()): string | null {
  if (Number.isNaN(next.getTime())) return "Informe a data da próxima revisão.";
  if (brDay(next) <= brDay(now)) return "A próxima revisão precisa ser depois de hoje.";
  if (next.getTime() - now.getTime() > MAX_REVIEW_DAYS * DAY_MS) return "Marque a próxima revisão para daqui a no máximo um ano.";
  return null;
}

export function suggestedNextReview(now: Date = new Date()): string {
  return addDays(brDay(now), REVIEW_WEEKS * 7);
}

export function reviewSummary(reviews: ReadonlyArray<{ onTime: boolean }>): { total: number; onTime: number; pct: number | null } {
  const onTime = reviews.filter((review) => review.onTime).length;
  return { total: reviews.length, onTime, pct: reviews.length ? Math.round((onTime / reviews.length) * 100) : null };
}

export const CLOSE_REASONS = [
  "Objetivos alcançados: a equipe vai elaborar um novo plano",
  "Mudança importante no estudante ou na turma",
  "Transferência de escola",
  "Fim do ano letivo",
] as const;
