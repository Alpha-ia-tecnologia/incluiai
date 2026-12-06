import { SUPPORT_LEVELS, clampSupport } from "./scale.ts";

/**
 * O próximo degrau, proposto pelos registros de aula.
 * O degrau de trabalho é o nível de apoio em que a equipe trabalha agora (no início, o do objetivo);
 * as atividades miram um degrau a menos de apoio, sem passar da meta.
 * Com as 3 aulas desde a última mudança, a plataforma propõe subir (menos apoio), manter ou descer (mais apoio).
 */
export const STEP_RULE = { lessons: 3, paceMin: 4, paceWindow: 8, paceMaxWeeks: 52 } as const;

export const STEP_DIRECTIONS = ["subir", "manter", "descer"] as const;
export type StepDirection = (typeof STEP_DIRECTIONS)[number];
/** `recordedAt`: quando a aula foi registrada; a janela desde a última mudança conta por ele (sem ele, pelo dia da aula). */
export type StepLessonInput = { date: Date | string; recordedAt?: Date | string; supportLevel: number };
export type StepProposal = { direction: StepDirection; from: number; to: number; reason: string };

const WEEK = 7 * 24 * 60 * 60 * 1000;
const time = (date: Date | string) => new Date(date).getTime();
const label = (level: number) => SUPPORT_LEVELS[clampSupport(level)].label;
const chronological = <T extends StepLessonInput>(lessons: readonly T[]) => [...lessons].sort((a, b) => time(a.date) - time(b.date));

export const workingStep = (objective: { currentSupport: number; stepSupport: number | null }) => clampSupport(objective.stepSupport ?? objective.currentSupport);

/** O degrau que a atividade mira: um nível a menos de apoio que o de trabalho, sem passar da meta. */
export const aimOf = (step: number, target: number) => Math.max(target, step - 1);

/** A decisão em palavras: o botão (com o degrau de destino) e o que fica no histórico. */
export const STEP_DECISION: Record<StepDirection, { button: (to: number) => string; done: string }> = {
  subir: { button: (to) => `Subir o degrau para ${label(to)}`, done: "Subiu" },
  manter: { button: (to) => `Manter em ${label(to)}`, done: "Manteve" },
  descer: { button: (to) => `Descer o degrau para ${label(to)}`, done: "Desceu" },
};

/** A proposta em uma frase: o que os registros mostraram e o que propõem. */
export const proposalText = (proposal: StepProposal) =>
  `${proposal.reason} ${proposal.direction === "manter" ? "Os registros pedem manter o degrau." : `Os registros propõem ${proposal.direction} para ${label(proposal.to)}.`}`;

export const isStepDirection = (value: string): value is StepDirection => (STEP_DIRECTIONS as readonly string[]).includes(value);

export function stepHistoryText(item: { direction: string; fromLevel: number; toLevel: number }): string {
  const decision = isStepDirection(item.direction) ? STEP_DECISION[item.direction].done : "Mudou";
  return item.fromLevel === item.toLevel ? `${decision} em ${label(item.toLevel)}` : `${decision} de ${label(item.fromLevel)} para ${label(item.toLevel)}`;
}

/** Os três níveis para quem escreve a atividade: o degrau de trabalho, o que a atividade mira e a meta do objetivo. */
export function stepLevels(objective: { currentSupport: number; stepSupport?: number | null; targetSupport: number }) {
  const step = workingStep({ currentSupport: objective.currentSupport, stepSupport: objective.stepSupport ?? null });
  return { step, aim: aimOf(step, objective.targetSupport), target: objective.targetSupport };
}

export function stepProposal(lessons: readonly StepLessonInput[], { step, target, since }: { step: number; target: number; since: Date | string | null }): StepProposal | null {
  const recent = chronological(lessons)
    .filter((lesson) => since === null || time(lesson.recordedAt ?? lesson.date) > time(since))
    .slice(-STEP_RULE.lessons)
    .map((lesson) => clampSupport(lesson.supportLevel));
  if (recent.length < STEP_RULE.lessons) return null;
  if (step < 5 && recent.every((level) => level > step)) {
    return { direction: "descer", from: step, to: step + 1, reason: `As ${STEP_RULE.lessons} últimas aulas precisaram de mais apoio que ${label(step)}.` };
  }
  // No degrau da meta, o próximo passo é marcar o objetivo como alcançado, não subir.
  if (step <= target) return null;
  if (recent.every((level) => level < step)) {
    return { direction: "subir", from: step, to: step - 1, reason: `As ${STEP_RULE.lessons} últimas aulas saíram com menos apoio que ${label(step)}.` };
  }
  return { direction: "manter", from: step, to: step, reason: `As ${STEP_RULE.lessons} últimas aulas ficaram em torno de ${label(step)}.` };
}

/** No ritmo das aulas recentes (reta pelos níveis no tempo), em quantas semanas o apoio chega à meta. Só para a equipe. */
export function paceEstimate(lessons: readonly StepLessonInput[], target: number): { weeks: number; text: string } | null {
  const recent = chronological(lessons).slice(-STEP_RULE.paceWindow);
  if (recent.length < STEP_RULE.paceMin) return null;
  const levels = recent.map((lesson) => clampSupport(lesson.supportLevel));
  const latest = levels.at(-1)!;
  if (latest <= target) return null;
  const start = time(recent[0].date);
  const weeks = recent.map((lesson) => (time(lesson.date) - start) / WEEK);
  const meanX = weeks.reduce((sum, value) => sum + value, 0) / weeks.length;
  const meanY = levels.reduce((sum, value) => sum + value, 0) / levels.length;
  const sxx = weeks.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  if (sxx === 0) return null;
  const slope = weeks.reduce((sum, value, index) => sum + (value - meanX) * (levels[index] - meanY), 0) / sxx;
  if (slope >= 0) return null;
  const until = Math.max(1, Math.round((latest - target) / -slope));
  return {
    weeks: until,
    text: until > STEP_RULE.paceMaxWeeks ? "No ritmo atual, a meta passa de um ano." : `No ritmo atual, meta em ~${until} ${until === 1 ? "semana" : "semanas"}.`,
  };
}
