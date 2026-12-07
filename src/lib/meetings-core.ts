import { brDay, formatDateShort, isIsoDay } from "./dates.ts";
import { readList, splitItems } from "./format.ts";
import { dueBadge } from "./work-queue-core.ts";

// Reuniões e combinados: quem participou, o que foi combinado e o próximo passo, que vira pendência de alguém.

export const AGREED_MAX = 1500;
export const STEP_MAX = 300;
export const OWNER_MAX = 80;

export const MEETING_PEOPLE = ["Família", "Sala comum", "AEE", "Coordenação", "Gestão", "Profissional de apoio", "Terapeuta", "O próprio estudante"];
export const FAMILY_OWNER = "Família";

export type MeetingInput = { date: string; participants: string; agreed: string; step: string; owner: string; due: string };
export type MeetingData = { date: string; participants: string[]; agreed: string; step: { text: string; owner: string; due: string } | null };
type Problem = { field: keyof MeetingInput; message: string };

export function readMeeting(input: MeetingInput, today: string = brDay()): { data: MeetingData; problems?: undefined } | { problems: Problem[] } {
  const problems: Problem[] = [];
  const participants = splitItems(input.participants).slice(0, 20);
  const agreed = input.agreed.trim().slice(0, AGREED_MAX);
  const step = input.step.trim().slice(0, STEP_MAX);
  const owner = input.owner.trim().slice(0, OWNER_MAX);
  if (!isIsoDay(input.date)) problems.push({ field: "date", message: "Informe o dia da reunião." });
  else if (input.date > today) problems.push({ field: "date", message: "Esta reunião ainda não aconteceu. Para marcar, mande o convite à família." });
  if (!participants.length) problems.push({ field: "participants", message: "Diga quem participou." });
  if (!agreed) problems.push({ field: "agreed", message: "Escreva o que foi combinado." });
  if (step) {
    if (!owner) problems.push({ field: "owner", message: "Diga com quem ficou o próximo passo." });
    if (!isIsoDay(input.due)) problems.push({ field: "due", message: "Diga até quando." });
    else if (isIsoDay(input.date) && input.due < input.date) problems.push({ field: "due", message: "O prazo não pode ser antes da reunião." });
  } else if (owner) problems.push({ field: "step", message: "Escreva o próximo passo." });
  return problems.length ? { problems } : { data: { date: input.date, participants, agreed, step: step ? { text: step, owner, due: input.due } : null } };
}

type Agreement = { nextStep: string | null; nextDue: Date | null; doneAt: Date | null };

export function agreementStatus(meeting: Agreement, now: Date = new Date()): { kind: "done" | "late" | "warn" | "soon"; label: string } | null {
  if (!meeting.nextStep || !meeting.nextDue) return null;
  if (meeting.doneAt) return { kind: "done", label: `Feito em ${formatDateShort(meeting.doneAt)}` };
  const badge = dueBadge(meeting.nextDue, now);
  return badge.kind === "soon" ? { kind: "soon", label: `Até ${formatDateShort(meeting.nextDue)}` } : badge;
}

const people = (names: readonly string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);
export const meetingPeople = (participants: string) => people(readList(participants));

const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** A reunião em poucas frases, para a linha do tempo. */
export function meetingSummary(meeting: { participants: string; agreed: string; nextStep: string | null; nextOwner: string | null; nextDue: Date | null }): string {
  const next = meeting.nextStep && meeting.nextDue ? `Próximo passo: ${meeting.nextStep} (${meeting.nextOwner}, até ${formatDateShort(meeting.nextDue)}).` : "";
  return [`Com ${meetingPeople(meeting.participants)}.`, sentence(meeting.agreed), next].filter(Boolean).join(" ");
}
