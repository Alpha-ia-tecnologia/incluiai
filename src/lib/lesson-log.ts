import { AEE_SESSION_STATUSES, CRITERION_MET, DIMENSIONS, PARTICIPATION, supportInfo } from "./scale.ts";
import { can, isLinkedRole, isRole, roleGroup, roleLabel } from "./roles.ts";
import { DAY_MS, addDays, brDay, dayFromInput, daysBetween, formatDateShort, isIsoDay } from "./dates.ts";
import { firstName } from "./format.ts";
import type { Problem } from "./user-error.ts";
import { reachedGoal, type SupportStepsData } from "./support-steps.ts";
import type { StepProposal } from "./objective-step.ts";

export const lessonLogHref = (studentId: string, objectiveId?: string | null) =>
  `/estudantes/${studentId}/diario${objectiveId ? `?objetivo=${encodeURIComponent(objectiveId)}` : ""}`;

export type LabelledObjective = { id: string; action: string; condition: string; criterion: string; dimension: string; targetSupport: number };

const SEPARATOR = " · ";
const ACTION_MAX = 70;
const DETAILS: ((objective: LabelledObjective) => string)[] = [(objective) => objective.condition.trim(), (objective) => objective.criterion.trim()];

function actionText(action: string, studentName: string) {
  let text = action.replace(/\s+/g, " ").trim();
  const first = studentName.trim().split(" ")[0] ?? "";
  if (first && text.toLocaleLowerCase("pt-BR").startsWith(`${first.toLocaleLowerCase("pt-BR")} `)) text = text.slice(first.length + 1);
  return text.length > ACTION_MAX ? `${text.slice(0, ACTION_MAX).replace(/\s+\S*$/, "")}…` : text;
}

function clashes<T>(list: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of list) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()].filter((group) => group.length > 1);
}

export function objectiveLabels(objectives: readonly LabelledObjective[], studentName = ""): Map<string, string> {
  const parts = new Map(objectives.map((objective) => [objective.id, [DIMENSIONS[objective.dimension] ?? objective.dimension, actionText(objective.action, studentName)].filter(Boolean)]));
  const text = (objective: LabelledObjective) => [...(parts.get(objective.id) ?? []), `meta ${supportInfo(objective.targetSupport).label}`].join(SEPARATOR);
  let pending = clashes(objectives, text);
  for (const detail of DETAILS) {
    for (const group of pending) {
      if (new Set(group.map(detail)).size < 2) continue;
      for (const objective of group) if (detail(objective)) parts.get(objective.id)?.push(detail(objective));
    }
    pending = pending.flatMap((group) => clashes(group, text));
  }
  const repeated = new Map(pending.flatMap((group) => group.map((objective, index) => [objective.id, index] as const)));
  return new Map(objectives.map((objective) => {
    const index = repeated.get(objective.id) ?? 0;
    return [objective.id, index ? `${text(objective)} (${index + 1})` : text(objective)];
  }));
}

export function defaultObjectiveId(objectives: readonly { id: string }[], records: readonly { objectiveId: string | null; date: Date }[], requested: readonly (string | null | undefined)[] = []): string {
  const ids = new Set(objectives.map((objective) => objective.id));
  const asked = requested.find((id) => id && ids.has(id));
  if (asked) return asked;
  const latest = new Map<string, number>();
  for (const record of records) {
    if (record.objectiveId && ids.has(record.objectiveId)) latest.set(record.objectiveId, Math.max(latest.get(record.objectiveId) ?? -Infinity, record.date.getTime()));
  }
  let chosen = "";
  let chosenAt = Infinity;
  for (const objective of objectives) {
    const at = latest.get(objective.id) ?? -Infinity;
    if (!chosen || at < chosenAt) [chosen, chosenAt] = [objective.id, at];
  }
  return chosen;
}

export const accountAuthorRole = (role: string): string => (isRole(role) && roleGroup(role) === "professor" ? role : "");

// O dia da aula: registrar no dia seguinte (ou depois de um feriado) sem a aula cair na data do envio.
export const LESSON_DAYS_BACK = 30;

/** Hoje, ontem e o dia mais antigo aceito, pelo dia de Brasília (AAAA-MM-DD). */
export function lessonDays(now: Date = new Date()) {
  const today = brDay(now);
  return { today, yesterday: addDays(today, -1), earliest: addDays(today, -LESSON_DAYS_BACK) };
}

/**
 * Hoje fica com a hora do envio; um dia até 30 para trás, ao meio-dia de Brasília. Sem o campo
 * (jogo, Assistente), é hoje; vazio, futuro ou mais antigo: null.
 */
export function lessonDate(day: string | null | undefined, now: Date = new Date()): Date | null {
  const today = brDay(now);
  if (day === undefined || day === null || day === today) return now;
  if (!isIsoDay(day)) return null;
  const back = daysBetween(day, today);
  return back > 0 && back <= LESSON_DAYS_BACK ? dayFromInput(day) : null;
}

// Corrigir ou excluir: quem registrou, por alguns dias, com rastro no histórico de acessos.
export const LESSON_EDIT_DAYS = 7;

export const canChangeLesson = (entry: { authorId: string | null; createdAt: Date }, userId: string, now: Date = new Date()): boolean =>
  Boolean(entry.authorId) && entry.authorId === userId && now.getTime() - entry.createdAt.getTime() <= LESSON_EDIT_DAYS * DAY_MS;

/** Ao corrigir, o formulário reabre no dia da aula: Hoje, Ontem ou Outro dia com a data. */
export function lessonDayChoice(date: Date, days: { today: string; yesterday: string }): { choice: "hoje" | "ontem" | "outro"; day: string } {
  const day = brDay(date);
  return { choice: day === days.today ? "hoje" : day === days.yesterday ? "ontem" : "outro", day };
}

// Frequência do AEE no mesmo envio: quem pode registrar a frequência e escreve como professor(a) do AEE.
export const asksAttendance = (viewerRole: string, authorRole: string): boolean => can(viewerRole, "recordAee") && authorRole === "professor_aee";

/** Falta ou cancelamento: o estudante não teve a aula, então só o motivo é preciso. */
export const missedLesson = (attendance: string | null | undefined): attendance is "falta" | "cancelamento" => attendance === "falta" || attendance === "cancelamento";

export type LessonAnswers = {
  participation: string;
  supportLevel: number;
  criterionMet: string;
  authorRole: string;
  lessonDay?: string | null;
  /** Só quando o registro pergunta pelo atendimento do AEE: realizado, falta ou cancelamento. */
  attendance?: string | null;
  reason?: string | null;
};

export const LESSON_PROBLEM = {
  lessonDay: `Escolha o dia da aula: de hoje até ${LESSON_DAYS_BACK} dias atrás.`,
  attendance: "Marque se o atendimento foi realizado, se o estudante faltou ou se foi cancelado.",
  participation: "Marque como o estudante participou.",
  supportLevel: "Escolha quanto apoio foi necessário.",
  criterionMet: "Marque se conseguiu realizar o que era esperado.",
  authorRole: "Escolha o seu papel neste registro.",
} as const;

const REASON_PROBLEM = { falta: "Diga o motivo da falta.", cancelamento: "Diga o motivo do cancelamento." } as const;

export function lessonProblems(answers: LessonAnswers, now: Date = new Date()): Problem[] {
  const role = answers.authorRole.trim();
  const attendance = answers.attendance || null;
  const missed = missedLesson(attendance);
  const missing: (keyof typeof LESSON_PROBLEM)[] = [
    ...(lessonDate(answers.lessonDay, now) ? [] : ["lessonDay" as const]),
    ...(attendance === null || (AEE_SESSION_STATUSES as readonly string[]).includes(attendance) ? [] : ["attendance" as const]),
    ...(missed ? [] : [
      ...(Object.hasOwn(PARTICIPATION, answers.participation) ? [] : ["participation" as const]),
      ...(Number.isInteger(answers.supportLevel) && answers.supportLevel >= 0 && answers.supportLevel <= 5 ? [] : ["supportLevel" as const]),
      ...(Object.hasOwn(CRITERION_MET, answers.criterionMet) ? [] : ["criterionMet" as const]),
    ]),
    ...(role && !isLinkedRole(role) ? [] : ["authorRole" as const]),
  ];
  const problems: Problem[] = missing.map((field) => ({ field, message: LESSON_PROBLEM[field] }));
  if (missed && !answers.reason?.trim()) problems.push({ field: "reason", message: REASON_PROBLEM[attendance] });
  return problems;
}

export const missingAnswers = (count: number) => `Para salvar, ${count === 1 ? "falta 1 resposta" : `faltam ${count} respostas`}:`;

export const supportFromInput = (value: unknown): number => (typeof value === "string" && /^\d$/.test(value.trim()) ? Number(value.trim()) : Number.NaN);

export function lastRecordLabel(date: Date | null | undefined, now: Date = new Date()): string {
  if (!date) return "Ainda sem registro";
  const days = daysBetween(brDay(date), brDay(now));
  return days <= 0 ? "Último registro hoje" : days === 1 ? "Último registro ontem" : `Último registro há ${days} dias`;
}

export type LessonTip = { lead: string; text: string };
type TipSource = { objectiveId: string | null; date: Date; recommendation: string | null; authorName: string | null; authorRole: string };

// Minúscula depois dos dois-pontos, menos em sigla ("PECS").
const continueSentence = (text: string) => (/^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLocaleLowerCase("pt-BR") + text.slice(1) : text);

/**
 * "O que tentar no próximo encontro" da última aula de cada objetivo (chave "" para sem objetivo do plano),
 * para abrir a aula seguinte: "Da última aula (12/11, Beatriz): repetir com menos ajuda". Só quando a última
 * aula deixou a dica; a de uma aula mais antiga já pode ter sido feita.
 */
export function lastLessonTips(entries: readonly TipSource[]): Map<string, LessonTip> {
  const last = new Map<string, TipSource>();
  for (const entry of entries) {
    const key = entry.objectiveId ?? "";
    const current = last.get(key);
    if (!current || entry.date > current.date) last.set(key, entry);
  }
  const tips = new Map<string, LessonTip>();
  for (const [key, entry] of last) {
    const text = entry.recommendation?.trim();
    if (!text) continue;
    const author = entry.authorName ? firstName(entry.authorName) : roleLabel(entry.authorRole);
    tips.set(key, { lead: `Da última aula (${formatDateShort(entry.date)}, ${author})`, text: continueSentence(text) });
  }
  return tips;
}

export type SavedLesson = {
  objectiveId: string | null;
  steps: SupportStepsData | null;
  /** A frequência do AEE salva junto, e o dia (AAAA-MM-DD): falta ou cancelamento não têm aula. */
  attendance?: "realizado" | "falta" | "cancelamento" | null;
  day?: string;
  /** O que os registros propõem para o degrau do objetivo; subir ou descer se decide no Plano. */
  proposal?: StepProposal | null;
};

export type LessonOutcome = { reached: boolean; level: string; goal: string | null; note: string; streak: number };

export function lessonOutcome(steps: Pick<SupportStepsData, "lessons" | "total" | "target">): LessonOutcome | null {
  const levels = steps.lessons.map((lesson) => lesson.level);
  const latest = levels.at(-1);
  if (latest === undefined) return null;
  let streak = 0;
  while (streak < levels.length && levels[levels.length - 1 - streak] === latest) streak += 1;
  const previous = levels.length > streak ? levels[levels.length - 1 - streak] : null;
  const note = steps.total === 1 ? "primeira aula registrada"
    : streak > 1 ? `${streak}ª aula seguida`
      : previous !== null && latest < previous ? "menos apoio que na aula anterior"
        : previous !== null && latest > previous ? "mais apoio que na aula anterior" : "";
  return { reached: reachedGoal(latest, steps.target), level: supportInfo(latest).label, goal: steps.target === null ? null : supportInfo(steps.target).label, note, streak };
}
