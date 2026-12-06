import { addDays, atBrasiliaTime, brDay, brYmd, daysBetween, formatDateShort, weekdayOf } from "./dates.ts";
import { firstName, plural } from "./format.ts";
import type { AlertKind } from "./student-alerts.ts";
import { PROFILE_REVIEW_DAYS } from "./work-queue-core.ts";

/** Os lembretes vão para o sino com este tipo (Notification.kind). */
export const REMINDER_KIND = "lembrete";
/** No máximo um lembrete por estudante neste intervalo; o do dia da revisão passa sempre. */
export const REMINDER_GAP_DAYS = 7;
const RUN_TIME = "07:00";
const MONDAY = 1;

/** Em ordem: o que vem primeiro quando há mais de um no mesmo dia. */
const TOPICS = ["revisao-0", "revisao-3", "faltas", "sem-atendimento", "revisao-14", "sondagem", "perfil"] as const;
export type ReminderTopic = (typeof TOPICS)[number];
export type Reminder = { topic: ReminderTopic; key: string; title: string; href: string };

export type ReminderFacts = {
  id: string;
  name: string;
  plan: { id: string; reviewDate: Date | null } | null;
  alerts: ReadonlyArray<{ kind: AlertKind; message: string; since: Date }>;
  /** Quando a próxima sondagem deve ser aplicada; sem sondagem, nada. */
  reassessDue: Date | null;
  profileReviewedAt: Date | null;
};

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase("pt-BR") + text.slice(1);

function reviewReminder(facts: ReminderFacts, now: Date): Reminder | null {
  const { plan } = facts;
  if (!plan?.reviewDate) return null;
  const left = daysBetween(brDay(now), brDay(plan.reviewDate));
  const topic: ReminderTopic | null = left === 0 ? "revisao-0" : left >= 1 && left <= 3 ? "revisao-3" : left >= 4 && left <= 14 ? "revisao-14" : null;
  if (!topic) return null;
  const who = firstName(facts.name);
  const when = left === 0 ? "hoje" : `${left === 1 ? "amanhã" : `em ${left} dias`}, em ${formatDateShort(plan.reviewDate)}`;
  return { topic, key: `${topic}:${plan.id}:${brDay(plan.reviewDate)}`, title: `A revisão do plano de ${who} é ${when}.`, href: `/estudantes/${facts.id}/ppi#revisao` };
}

/** O que pede um lembrete hoje para um estudante, na ordem em que deve vir. */
export function reminderCandidates(facts: ReminderFacts, now: Date): Reminder[] {
  const who = firstName(facts.name);
  const items: Reminder[] = [];
  const review = reviewReminder(facts, now);
  if (review) items.push(review);
  const attendance = `/estudantes/${facts.id}/atendimentos-aee`;
  for (const alert of facts.alerts) {
    if (alert.kind === "faltas_seguidas") items.push({ topic: "faltas", key: `faltas:${facts.id}:${brDay(alert.since)}`, title: `${who} ${lowerFirst(alert.message)}`, href: attendance });
    if (alert.kind === "sem_atendimento") items.push({ topic: "sem-atendimento", key: `sem-atendimento:${facts.id}:${brDay(alert.since)}`, title: `${who} está ${lowerFirst(alert.message)}`, href: attendance });
  }
  if (facts.reassessDue && brDay(facts.reassessDue) <= brDay(now)) {
    const title = brDay(facts.reassessDue) === brDay(now) ? `A sondagem de ${who} vence hoje.` : `A sondagem de ${who} venceu em ${formatDateShort(facts.reassessDue)}.`;
    items.push({ topic: "sondagem", key: `sondagem:${facts.id}:${brDay(facts.reassessDue)}`, title, href: `/estudantes/${facts.id}/sondagem` });
  }
  if (facts.profileReviewedAt && daysBetween(brDay(facts.profileReviewedAt), brDay(now)) >= PROFILE_REVIEW_DAYS) {
    items.push({ topic: "perfil", key: `perfil:${facts.id}:${brDay(facts.profileReviewedAt)}`, title: `O perfil de ${who} não é revisto desde ${formatDateShort(facts.profileReviewedAt)}.`, href: `/estudantes/${facts.id}/perfil` });
  }
  return items.sort((a, b) => TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic));
}

/**
 * O lembrete que vai agora para uma pessoa sobre um estudante: o primeiro que ela ainda não recebeu,
 * se o último lembrete desse estudante foi há uma semana ou mais. O do dia da revisão não espera.
 */
export function chooseReminder(candidates: ReadonlyArray<Reminder>, history: { sent: Iterable<string>; lastAt: Date | null }, now: Date): Reminder | null {
  const sent = new Set(history.sent);
  const next = candidates.find((item) => !sent.has(item.key));
  if (!next) return null;
  const rested = !history.lastAt || daysBetween(brDay(history.lastAt), brDay(now)) >= REMINDER_GAP_DAYS;
  return rested || next.topic === "revisao-0" ? next : null;
}

/** Os lembretes saem todo dia às 7h de Brasília. */
export function nextDailyRun(now: Date): Date {
  const today = atBrasiliaTime(brDay(now), RUN_TIME);
  return today.getTime() > now.getTime() ? today : atBrasiliaTime(addDays(brDay(now), 1), RUN_TIME);
}

/** O resumo semanal sai às segundas às 7h de Brasília. */
export function nextWeeklyRun(now: Date): Date {
  const today = brDay(now);
  const ahead = (MONDAY - weekdayOf(brYmd(now)) + 7) % 7;
  const candidate = atBrasiliaTime(addDays(today, ahead), RUN_TIME);
  return candidate.getTime() > now.getTime() ? candidate : atBrasiliaTime(addDays(today, ahead + 7), RUN_TIME);
}

type Pending = { count: number | null; crossed: boolean };

/** O resumo da semana por e-mail: quantas pendências e quantas vencidas, sem nomes. Nada a dizer, nada vai. */
export function weeklySummaryEmail(due: ReadonlyArray<Pending>, appUrl: string | null): { subject: string; text: string } | null {
  const total = due.reduce((sum, item) => sum + (item.count ?? 1), 0);
  if (!total) return null;
  const late = due.filter((item) => item.crossed).reduce((sum, item) => sum + (item.count ?? 1), 0);
  return {
    subject: "IncluiEdu: o resumo da sua semana",
    text: [
      "Bom dia!",
      "",
      `Há ${plural(total, "pendência", "pendências")} na sua lista, ${late ? `${late} com o prazo vencido` : "nenhuma com o prazo vencido"}.`,
      "",
      ...(appUrl ? ["Para ver quais são, entre na plataforma:", appUrl] : ["Para ver quais são, entre na plataforma."]),
      "",
      "Este e-mail não traz nomes de estudantes. Para deixar de recebê-lo, desmarque \"Resumo semanal por e-mail\" em Avisos.",
    ].join("\n"),
  };
}
