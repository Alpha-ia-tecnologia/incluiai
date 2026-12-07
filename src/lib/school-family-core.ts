import { DAY_MS, atBrasiliaTime, formatTime, formatWeekdayDate, isIsoDay } from "./dates.ts";

// O ciclo escola ↔ família: a escola manda um recado (que pode ser o convite para uma reunião) e a família
// responde com um toque; a família conta algo e a escola marca como visto, com uma resposta curta se quiser.
// Não é uma conversa: cada lado fala uma vez.

export const MESSAGE_MAX = 500;
export const REPLY_MAX = 280;
export const PLACE_MAX = 120;

export type MessageAnswer = "ciente" | "vou" | "nao_posso";
export const ANSWERS = { recado: ["ciente"], reuniao: ["vou", "nao_posso"] } as const satisfies Record<string, readonly MessageAnswer[]>;
export const ANSWER_LABEL: Record<MessageAnswer, string> = { ciente: "Ciente", vou: "Vou", nao_posso: "Não posso ir" };

export type MessageRow = {
  id: string;
  text: string;
  meetingAt: Date | null;
  place: string | null;
  canceledAt: Date | null;
  answer: string | null;
  answeredAt: Date | null;
  answeredBy: string | null;
  createdAt: Date;
};

export const answersOf = (message: Pick<MessageRow, "meetingAt">): readonly MessageAnswer[] => (message.meetingAt ? ANSWERS.reuniao : ANSWERS.recado);

/** "Quinta-feira, 10 de dezembro, às 14:00" */
export const meetingWhen = (date: Date): string => `${formatWeekdayDate(date)}, às ${formatTime(date)}`;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export type MessageInput = { kind: "recado" | "reuniao"; text: string; date: string; time: string; place: string };

export function readMessage(input: MessageInput, now: Date = new Date()): { text: string; meetingAt: Date | null; place: string | null; error?: undefined } | { error: string } {
  const text = input.text.trim();
  if (text.length > MESSAGE_MAX) return { error: `O recado passa de ${MESSAGE_MAX} letras. Deixe só o principal.` };
  if (input.kind === "recado") return text ? { text, meetingAt: null, place: null } : { error: "Escreva o recado." };
  if (!isIsoDay(input.date) || !TIME.test(input.time)) return { error: "Escolha o dia e a hora da reunião." };
  const meetingAt = atBrasiliaTime(input.date, input.time);
  if (meetingAt <= now) return { error: "Este dia e esta hora já passaram. Escolha outros." };
  return { text, meetingAt, place: input.place.trim().slice(0, PLACE_MAX) || null };
}

export function readReply(value: string): { reply: string; error?: undefined } | { error: string } {
  const reply = value.trim();
  if (!reply) return { error: "Escreva a resposta." };
  return reply.length > REPLY_MAX ? { error: `A resposta passa de ${REPLY_MAX} letras. Deixe só o principal.` } : { reply };
}

const isPast = (message: Pick<MessageRow, "meetingAt">, now: Date) => message.meetingAt !== null && message.meetingAt <= now;

export function answerProblem(message: Pick<MessageRow, "meetingAt" | "canceledAt">, answer: string, now: Date = new Date()): string | null {
  if (message.canceledAt) return "A escola cancelou esta reunião.";
  if (isPast(message, now)) return "Esta reunião já passou.";
  return (answersOf(message) as readonly string[]).includes(answer) ? null : "Escolha uma das respostas do recado.";
}

/** A situação do recado, para a escola. */
export function messageStatus(message: Pick<MessageRow, "meetingAt" | "canceledAt" | "answer">, now: Date = new Date()): { kind: "todo" | "done" | "warn" | "off"; label: string } {
  if (message.canceledAt) return { kind: "off", label: "Cancelada" };
  if (message.answer === "ciente") return { kind: "done", label: "Ciente" };
  if (message.answer === "vou") return { kind: "done", label: "Vai à reunião" };
  if (message.answer === "nao_posso") return { kind: "warn", label: "Não pode ir" };
  return isPast(message, now) ? { kind: "off", label: "Passou sem resposta" } : { kind: "todo", label: "Sem resposta" };
}

const RECENT_DAYS = 30;
const isRecent = (date: Date, now: Date) => now.getTime() - date.getTime() < RECENT_DAYS * DAY_MS;

/** Os recados no portal: os que esperam resposta, as reuniões marcadas e os do último mês. */
export function familyMessages<T extends MessageRow>(messages: readonly T[], now: Date = new Date()): (T & { waiting: boolean })[] {
  const group = (message: T) => (!message.canceledAt && !message.answer ? 0 : message.meetingAt && !message.canceledAt ? 1 : 2);
  return messages
    .filter((message) => {
      if (isPast(message, now)) return false;
      if (message.meetingAt || !message.answer) return true;
      return isRecent(message.createdAt, now);
    })
    .sort((a, b) => group(a) - group(b) || (group(a) === 1 ? a.meetingAt!.getTime() - b.meetingAt!.getTime() : b.createdAt.getTime() - a.createdAt.getTime()))
    .map((message) => ({ ...message, waiting: group(message) === 0 }));
}

type Seen = { seenAt: Date | null; seenBy: string | null; reply: string | null };
export type ToldItem = Seen & { id: string; kind: "conquista" | "semana"; date: Date; text: string; author: string };

/** O que a família contou (conquistas, atividades de casa e a pergunta da semana) numa lista só, do mais novo. */
export function toldList(
  notes: readonly (Seen & { id: string; date: Date; note: string; author: string })[],
  checkIns: readonly (Seen & { id: string; createdAt: Date; answers: readonly string[]; note: string | null; authorName: string })[],
): ToldItem[] {
  const seen = ({ seenAt, seenBy, reply }: Seen): Seen => ({ seenAt, seenBy, reply });
  return [
    ...notes.map((note): ToldItem => ({ id: note.id, kind: "conquista", date: note.date, text: note.note, author: note.author, ...seen(note) })),
    ...checkIns.map((item): ToldItem => ({ id: item.id, kind: "semana", date: item.createdAt, text: [item.answers.join(", "), item.note].filter(Boolean).join(". "), author: item.authorName, ...seen(item) })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** Falta a escola marcar como visto. O que é antigo (de antes deste recurso, por exemplo) não vira cobrança. */
export const waitsForSchool = (item: { date: Date; seenAt: Date | null }, now: Date = new Date()): boolean => !item.seenAt && isRecent(item.date, now);
