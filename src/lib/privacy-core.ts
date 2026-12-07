import { EMAIL_RE } from "./accounts-core.ts";
import { addDays, brDay, dayEnd, dayStart, daysUntil, formatDateShort } from "./dates.ts";
import type { Problem } from "./user-error.ts";

// Central de privacidade (LGPD): pedidos da família com prazo, encarregado e guarda dos encerrados.

export const REQUEST_KINDS = ["copia", "correcao", "eliminacao"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const REQUEST_LABEL: Record<RequestKind, string> = { copia: "Cópia dos dados", correcao: "Correção de um dado", eliminacao: "Eliminação de dados" };
export const requestLabel = (kind: string) => REQUEST_LABEL[kind as RequestKind] ?? kind;

/** O prazo, quando a rede ainda não definiu o dela (LGPD, art. 19). */
export const DEFAULT_REQUEST_DAYS = 15;
const MAX_REQUEST_DAYS = 30;
const MAX_GUARD_YEARS = 100;
export const COPY_DAYS = 30;
export const REQUEST_MAX = 1000;
export const ANSWER_MAX = 1000;
export const NOTICE_MAX = 4000;
const NEAR_DAYS = 3;

const clean = (text: string, max: number) => text.trim().slice(0, max);

const WHAT_TO_SAY: Record<RequestKind, string | null> = {
  copia: null,
  correcao: "Escreva o que está errado e como deve ficar.",
  eliminacao: "Escreva quais dados vocês querem eliminar e por quê.",
};

export type RequestInput = { kind: string; text: string };
export function readRequest(input: RequestInput): { kind: RequestKind; text: string | null; error?: undefined } | { error: string } {
  const kind = REQUEST_KINDS.find((value) => value === input.kind);
  if (!kind) return { error: "Escolha o que vocês querem pedir." };
  const text = clean(input.text, REQUEST_MAX);
  const missing = WHAT_TO_SAY[kind];
  if (missing && text.length < 10) return { error: missing };
  return { kind, text: text || null };
}

export const requestDue = (createdAt: Date, days: number): Date => dayEnd(addDays(brDay(createdAt), days));

type RequestRow = { status: string; dueAt: Date };
export type RequestStatus = { kind: "done" | "off" | "late" | "warn" | "todo"; label: string };
export function requestStatus({ status, dueAt }: RequestRow, now: Date = new Date()): RequestStatus {
  if (status === "atendido") return { kind: "done", label: "Atendido" };
  if (status === "nao_atendido") return { kind: "off", label: "Não atendido" };
  const days = daysUntil(dueAt, now);
  if (days < 0) return { kind: "late", label: days === -1 ? "Venceu ontem" : `Venceu há ${-days} dias` };
  if (days > NEAR_DAYS) return { kind: "todo", label: `Responder até ${formatDateShort(dueAt)}` };
  return { kind: "warn", label: days === 0 ? "Vence hoje" : days === 1 ? "Vence amanhã" : `Vence em ${days} dias` };
}

export function requestStatusForFamily(request: RequestRow, now: Date = new Date()): { kind: RequestStatus["kind"] | "doing"; label: string } {
  const status = requestStatus(request, now);
  if (status.kind === "done" || status.kind === "off") return status;
  return status.kind === "late" ? { kind: "late", label: "Resposta atrasada" } : { kind: "doing", label: `Resposta até ${formatDateShort(request.dueAt)}` };
}

export function readAnswer(input: { outcome: string; text: string }): { status: "atendido" | "nao_atendido"; answer: string; error?: undefined } | { error: string } {
  const status = (["atendido", "nao_atendido"] as const).find((value) => value === input.outcome);
  if (!status) return { error: "Escolha se o pedido foi atendido." };
  const answer = clean(input.text, ANSWER_MAX);
  if (answer.length < 5) return { error: "Explique a resposta: a família lê este texto." };
  return { status, answer };
}

/** Até quando a família abre a cópia que a escola liberou; nulo quando não há cópia aberta. */
export function copyUntil(request: { kind: string; status: string; answeredAt: Date | null }, now: Date = new Date()): Date | null {
  if (request.kind !== "copia" || request.status !== "atendido" || !request.answeredAt) return null;
  const until = dayEnd(addDays(brDay(request.answeredAt), COPY_DAYS));
  return now <= until ? until : null;
}

/** Até que dia os dados de quem saiu ficam guardados (a regra da rede, contada da saída). */
export function guardStatus(exitAt: Date | null, years: number | null, now: Date = new Date()): { until: string; over: boolean } | null {
  if (!exitAt || !years) return null;
  const [year, month, day] = brDay(exitAt).split("-").map(Number);
  const until = new Date(Date.UTC(year + years, month - 1, day, 12)).toISOString().slice(0, 10);
  return { until, over: brDay(now) > until };
}

export type PrivacySettings = { dpoName: string | null; dpoEmail: string | null; dpoPhone: string | null; privacyNotice: string | null; requestDays: number; guardYears: number | null };
export type PrivacySettingsInput = Record<keyof PrivacySettings, string>;

const wholeBetween = (text: string, min: number, max: number) => {
  const value = Number(text);
  return /^\d+$/.test(text) && value >= min && value <= max ? value : null;
};

export function readPrivacySettings(input: PrivacySettingsInput): (PrivacySettings & { problems?: undefined }) | { problems: Problem[] } {
  const problems: Problem[] = [];
  const dpoName = clean(input.dpoName, 120);
  const dpoEmail = clean(input.dpoEmail, 160);
  const dpoPhone = clean(input.dpoPhone, 40);
  if (!dpoName) problems.push({ field: "dpoName", message: "Informe quem responde pela proteção de dados." });
  if (dpoEmail && !EMAIL_RE.test(dpoEmail)) problems.push({ field: "dpoEmail", message: "Confira o e-mail." });
  else if (!dpoEmail && !dpoPhone) problems.push({ field: "dpoEmail", message: "Informe o e-mail ou o telefone: é por ele que a família fala com o encarregado." });
  const requestDays = wholeBetween(input.requestDays.trim(), 1, MAX_REQUEST_DAYS);
  if (requestDays === null) problems.push({ field: "requestDays", message: `Informe de 1 a ${MAX_REQUEST_DAYS} dias.` });
  const years = input.guardYears.trim();
  const guardYears = years ? wholeBetween(years, 1, MAX_GUARD_YEARS) : null;
  if (years && guardYears === null) problems.push({ field: "guardYears", message: `Informe de 1 a ${MAX_GUARD_YEARS} anos, ou deixe em branco.` });
  if (problems.length || requestDays === null) return { problems };
  return { dpoName, dpoEmail: dpoEmail || null, dpoPhone: dpoPhone || null, privacyNotice: clean(input.privacyNotice, NOTICE_MAX) || null, requestDays, guardYears };
}

export const ACCESS_PERIODS = [{ key: "90d", label: "90 dias" }, { key: "12m", label: "12 meses" }, { key: "tudo", label: "Tudo" }] as const;
export type AccessPeriod = (typeof ACCESS_PERIODS)[number]["key"];
export const accessPeriod = (value: string | null | undefined): AccessPeriod => ACCESS_PERIODS.find((item) => item.key === value)?.key ?? "90d";

export function accessSince(period: AccessPeriod, now: Date): Date | null {
  if (period === "tudo") return null;
  if (period === "90d") return dayStart(addDays(brDay(now), -90));
  const [year, rest] = [Number(brDay(now).slice(0, 4)), brDay(now).slice(4)];
  return dayStart(`${year - 1}${rest === "-02-29" ? "-02-28" : rest}`);
}

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** A eliminação não tem volta: quem faz escreve o nome do estudante. */
export const confirmsName = (typed: string, name: string): boolean => plain(typed) !== "" && plain(typed) === plain(name);
