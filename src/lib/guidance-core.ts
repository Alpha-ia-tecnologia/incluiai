import { splitItems } from "./format.ts";

// A conversa com o terapeuta, nos dois sentidos: a escola pede uma orientação e conta o que testou.

export const GUIDANCE_REQUEST_MAX = 500;

export const TRIAL_OUTCOMES = ["testamos", "ajudou", "nao_ajudou"] as const;
export type TrialOutcome = (typeof TRIAL_OUTCOMES)[number];
export const TRIAL_LABEL: Record<TrialOutcome, string> = { testamos: "Testamos", ajudou: "Ajudou", nao_ajudou: "Não ajudou" };
export const TRIAL_STATUS: Record<TrialOutcome, "doing" | "done" | "off"> = { testamos: "doing", ajudou: "done", nao_ajudou: "off" };
export const trialOutcome = (value: string): TrialOutcome | null => TRIAL_OUTCOMES.find((item) => item === value) ?? null;

export function readGuidanceRequest(input: string): { text: string; error?: undefined } | { error: string } {
  const text = input.trim().slice(0, GUIDANCE_REQUEST_MAX);
  return text.length < 10 ? { error: "Escreva em uma frase o que a escola precisa saber." } : { text };
}

type Report = { strategiesToTry: string; schoolGuidance: string };

/** O que a escola pode testar: as estratégias e as orientações, cada uma uma vez. */
export function guidanceItems(report: Report): string[] {
  const seen = new Set<string>();
  return [...splitItems(report.strategiesToTry), ...splitItems(report.schoolGuidance)].filter((item) => {
    const key = item.toLocaleLowerCase("pt-BR");
    if (!item || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const trialsOf = <T extends { item: string }>(report: Report, trials: readonly T[]): { item: string; trial: T | null }[] =>
  guidanceItems(report).map((item) => ({ item, trial: trials.find((trial) => trial.item === item) ?? null }));

export function trialText(rows: ReadonlyArray<{ trial: { outcome: string } | null }>): string {
  const tried = rows.filter((row) => row.trial);
  if (!tried.length) return "Nada testado ainda";
  const helped = tried.filter((row) => row.trial!.outcome === "ajudou").length;
  return `${tried.length} de ${rows.length} ${tried.length === 1 ? "testada" : "testadas"}${helped ? `, ${helped} ${helped === 1 ? "ajudou" : "ajudaram"}` : ""}`;
}
