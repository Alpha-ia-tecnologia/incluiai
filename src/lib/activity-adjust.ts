import { parseJson, readList } from "./format.ts";
import { PREPARED_ACTIVITY_STATUSES } from "./scale.ts";
import type { Problem } from "./user-error.ts";

/**
 * Ajustar uma sugestão antes de usar: a equipe muda o texto, a sugestão como veio fica guardada
 * e a atividade passa a mostrar "Ajustada pela equipe". É a base da métrica "% de sugestões ajustadas".
 */
export type ActivityText = {
  title: string;
  durationMinutes: number;
  materials: string[];
  steps: string[];
  responseForm: string;
  successCriterion: string;
  planB: string;
};

type StoredText = { title: string; durationMinutes: number; materials: string; steps: string; responseForm: string; successCriterion: string; planB: string };

export const ADJUST_LIMITS = { title: 160, text: 600, line: 300, lines: 12, minutes: { min: 1, max: 120 } } as const;

export const ADJUST_PROBLEM = {
  title: "Dê um nome à atividade.",
  durationMinutes: `Diga quantos minutos a atividade dura: de ${ADJUST_LIMITS.minutes.min} a ${ADJUST_LIMITS.minutes.max}.`,
  steps: `Escreva os passos, um por linha: de 1 a ${ADJUST_LIMITS.lines}.`,
  responseForm: "Diga como o estudante pode responder.",
  successCriterion: "Diga o que observar no resultado.",
} as const;

export const linesOf = (text: string): string[] => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

export const activityText = (row: StoredText): ActivityText => ({
  title: row.title,
  durationMinutes: row.durationMinutes,
  materials: readList(row.materials),
  steps: readList(row.steps),
  responseForm: row.responseForm,
  successCriterion: row.successCriterion,
  planB: row.planB,
});

export function adjustProblems(text: ActivityText): Problem[] {
  const { min, max } = ADJUST_LIMITS.minutes;
  const missing: (keyof typeof ADJUST_PROBLEM)[] = [
    ...(text.title.trim() ? [] : ["title" as const]),
    ...(Number.isInteger(text.durationMinutes) && text.durationMinutes >= min && text.durationMinutes <= max ? [] : ["durationMinutes" as const]),
    ...(text.steps.length >= 1 && text.steps.length <= ADJUST_LIMITS.lines ? [] : ["steps" as const]),
    ...(text.responseForm.trim() ? [] : ["responseForm" as const]),
    ...(text.successCriterion.trim() ? [] : ["successCriterion" as const]),
  ];
  return missing.map((field) => ({ field, message: ADJUST_PROBLEM[field] }));
}

const sameText = (a: ActivityText, b: ActivityText) => JSON.stringify(a) === JSON.stringify(b);

/** A sugestão como veio, se a equipe ajustou; null se nunca ajustou. */
export const originalOf = (row: { original: string | null }): ActivityText | null => (row.original ? parseJson<ActivityText | null>(row.original, null) : null);

/**
 * O original a guardar depois do ajuste: o de antes do primeiro ajuste. Salvar sem mudar nada,
 * ou voltar ao texto da sugestão, não é ajuste (original null).
 */
export function adjustment(row: StoredText & { original: string | null }, next: ActivityText): { original: string | null } {
  const base = originalOf(row) ?? activityText(row);
  return { original: sameText(base, next) ? null : JSON.stringify(base) };
}

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Adesão: usadas (aceitas ou aplicadas) entre as avaliadas. Ajustadas: entre as usadas. */
export function activityUse(activities: readonly { status: string; adjustedAt: Date | null }[]) {
  const decided = activities.filter((activity) => activity.status !== "sugerida");
  const used = decided.filter((activity) => PREPARED_ACTIVITY_STATUSES.includes(activity.status));
  const adjusted = used.filter((activity) => activity.adjustedAt).length;
  return { total: activities.length, decided: decided.length, used: used.length, adhesion: percent(used.length, decided.length), adjusted, adjustedShare: percent(adjusted, used.length) };
}
