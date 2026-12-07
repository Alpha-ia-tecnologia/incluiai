import { plural } from "./format.ts";
import { GRADE_YEAR_OPTIONS, GRADES_BY_STAGE } from "./form-options.ts";

// A vida escolar do estudante: o que falta no cadastro, a saída com motivo e a virada do ano.

/** O que o arquivo do Censo não diz; a escola completa em "Cadastros a completar". */
export const TO_FILL = "A informar";

const REGISTRY_FIELDS = { gradeYear: "ano", className: "turma", shift: "turno", guardianName: "responsável" } as const;
export type RegistryField = keyof typeof REGISTRY_FIELDS;
const FIELD_ORDER = Object.keys(REGISTRY_FIELDS) as RegistryField[];

export const isToFill = (value: string) => !value.trim() || value.trim().toLowerCase() === TO_FILL.toLowerCase();

/** Os estudantes com algum campo a completar (Prisma). */
export const incompleteWhere = { OR: FIELD_ORDER.map((field) => ({ [field]: TO_FILL })) };

export const missingFields = (student: Record<RegistryField, string>): RegistryField[] => FIELD_ORDER.filter((field) => isToFill(student[field]));

export function missingText(student: Record<RegistryField, string>): string {
  const names = missingFields(student).map((field) => REGISTRY_FIELDS[field]);
  if (!names.length) return "";
  return `Falta ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`}`;
}

/** Por que o estudante deixa de ser acompanhado. Quem foi para outra rede fica "transferido"; os outros, "inativo". */
export const EXIT_REASONS = [
  { value: "outra_rede", label: "Foi para outra rede de ensino", status: "transferido" },
  { value: "mudanca", label: "Mudou de município", status: "transferido" },
  { value: "concluiu", label: "Concluiu a última etapa da rede", status: "inativo" },
  { value: "parou", label: "Parou de frequentar", status: "inativo" },
  { value: "falecimento", label: "Falecimento", status: "inativo" },
  { value: "engano", label: "Cadastro repetido ou feito por engano", status: "inativo" },
  { value: "outro", label: "Outro motivo", status: "inativo" },
] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export const exitReason = (value: string | null | undefined): ExitReason | null => EXIT_REASONS.find((reason) => reason.value === value) ?? null;

export type EnrollmentKind = "transferencia" | "ano" | "saida" | "retorno";

// EJA e multisseriada não têm um "próximo ano" que dê para supor.
const LADDER = GRADE_YEAR_OPTIONS.filter((grade) => !GRADES_BY_STAGE.eja.includes(grade));

export const stageOfGrade = (gradeYear: string): string | undefined => Object.entries(GRADES_BY_STAGE).find(([, grades]) => grades.includes(gradeYear))?.[0];

export function nextGrade(gradeYear: string): { gradeYear: string; stage: string } | null {
  const position = LADDER.indexOf(gradeYear.trim());
  const next = position >= 0 ? LADDER[position + 1] : undefined;
  if (!next) return null;
  return { gradeYear: next, stage: stageOfGrade(next)! };
}

export const YEAR_TURN_CHOICES = ["avanca", "continua", "concluiu", "depois"] as const;
export type YearTurnChoice = (typeof YEAR_TURN_CHOICES)[number];

/** A escolha que já vem marcada: no 9º ano a rede municipal costuma terminar, então a escola decide. */
export const yearTurnChoice = (gradeYear: string): YearTurnChoice => (nextGrade(gradeYear) && gradeYear.trim() !== "9º ano" ? "avanca" : "depois");

export type YearTurnCounts = { moved: number; stayed: number; closed: number; skipped: number };

/** Depois de virar o ano, a tela volta com o resultado: a turma pode ter ficado vazia. */
export const yearTurnHref = (classKey: string, { moved, stayed, closed, skipped }: YearTurnCounts) =>
  `/cadastros/virada?${new URLSearchParams({ turma: classKey, feito: [moved, stayed, closed, skipped].join("-") })}`;

export function readYearTurn(query: Record<string, string | string[] | undefined>): string {
  const value = Array.isArray(query.feito) ? query.feito[0] : query.feito;
  if (!value || !/^\d+(-\d+){3}$/.test(value)) return "";
  const [moved, stayed, closed, skipped] = value.split("-").map(Number);
  const parts = [
    moved ? plural(moved, "estudante avançou", "estudantes avançaram") : "",
    stayed ? `${stayed} ${stayed === 1 ? "continua" : "continuam"} no mesmo ano` : "",
    closed ? plural(closed, "concluiu", "concluíram") : "",
    skipped ? `${skipped} já ${skipped === 1 ? "tinha mudado" : "tinham mudado"}` : "",
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : "";
}
