import { CRITERION_MET, PARTICIPATION } from "./scale.ts";
import { lessonDays } from "./lesson-log.ts";
import type { Problem } from "./user-error.ts";

/**
 * Registrar a aula da turma de uma vez: uma linha por estudante, com Faltou num toque
 * ou os 3 toques do registro (participação, apoio e resultado), o objetivo de cada um já escolhido.
 */

/** A turma é a escola com o nome da turma (o mesmo filtro da lista de estudantes). */
export const classKeyOf = (student: { schoolId: string; className: string }) => `${student.schoolId}|${student.className}`;

export function parseClassKey(key: string): { schoolId: string; className: string } | null {
  const cut = key.indexOf("|");
  if (cut <= 0 || cut === key.length - 1) return null;
  return { schoolId: key.slice(0, cut), className: key.slice(cut + 1) };
}

export const classSheetHref = (key: string) => `/estudantes/registrar-turma?${new URLSearchParams({ turma: key })}`;

/** Depois de salvar, a folha volta vazia, com o aviso de quantas aulas e faltas. */
export type ClassSaved = { lessons: number; absent: number; attendance: boolean };

export const classSavedHref = (key: string, { lessons, absent, attendance }: ClassSaved) =>
  `/estudantes/registrar-turma?${new URLSearchParams({ turma: key, salvo: `${lessons}-${absent}${attendance ? "-aee" : ""}` })}`;

export function readClassSaved(query: Record<string, string | string[] | undefined>): ClassSaved | null {
  const value = Array.isArray(query.salvo) ? query.salvo[0] : query.salvo;
  const match = (value ?? "").match(/^(\d+)-(\d+)(-aee)?$/);
  return match ? { lessons: Number(match[1]), absent: Number(match[2]), attendance: Boolean(match[3]) } : null;
}

/** O dia da aula da turma (AAAA-MM-DD): hoje, ontem ou o dia escolhido; "outro" sem data fica vazio (e o aviso pede o dia). */
export function classLessonDay(choice: string, other: string, now: Date = new Date()): string {
  const days = lessonDays(now);
  if (choice === "ontem") return days.yesterday;
  if (choice === "outro") return other.trim();
  return days.today;
}

const FIELD = { absent: "faltou", objective: "objetivo", participation: "participacao", support: "apoio", criterion: "resultado", reason: "motivo" } as const;
export type ClassFieldKind = keyof typeof FIELD;
export const classField = (kind: ClassFieldKind, studentId: string) => `${FIELD[kind]}-${studentId}`;

export type ClassRow = { studentId: string; absent: boolean; objectiveId: string; participation: string; supportLevel: number; criterionMet: string; reason: string };

export function readClassRows(studentIds: readonly string[], read: (name: string) => string | null): ClassRow[] {
  return studentIds.map((studentId) => {
    const value = (kind: ClassFieldKind) => (read(classField(kind, studentId)) ?? "").trim();
    const support = value("support");
    return {
      studentId,
      absent: value("absent") === "1",
      objectiveId: value("objective"),
      participation: value("participation"),
      supportLevel: support === "" ? Number.NaN : Number(support),
      criterionMet: value("criterion"),
      reason: value("reason").slice(0, 300),
    };
  });
}

export const CLASS_PROBLEM = {
  untouched: (name: string) => `${name}: marque Faltou ou responda participação, apoio e resultado.`,
  participation: (name: string) => `${name}: falta a participação.`,
  support: (name: string) => `${name}: falta o apoio.`,
  criterion: (name: string) => `${name}: falta o resultado.`,
  reason: (name: string) => `${name}: diga o motivo da falta.`,
} as const;

const validSupport = (level: number) => Number.isInteger(level) && level >= 0 && level <= 5;

/** O que falta em cada linha, com o nome do estudante; `attendance`: a falta é do AEE e precisa do motivo. */
export function classSheetProblems(rows: readonly ClassRow[], nameOf: (studentId: string) => string, { attendance }: { attendance: boolean }): Problem[] {
  return rows.flatMap((row): Problem[] => {
    const name = nameOf(row.studentId);
    if (row.absent) return attendance && !row.reason ? [{ field: classField("reason", row.studentId), message: CLASS_PROBLEM.reason(name) }] : [];
    const missing = ([
      ["participation", Object.hasOwn(PARTICIPATION, row.participation)],
      ["support", validSupport(row.supportLevel)],
      ["criterion", Object.hasOwn(CRITERION_MET, row.criterionMet)],
    ] as const).filter(([, ok]) => !ok).map(([kind]) => kind);
    if (missing.length === 3) return [{ field: classField("participation", row.studentId), message: CLASS_PROBLEM.untouched(name) }];
    return missing.map((kind) => ({ field: classField(kind, row.studentId), message: CLASS_PROBLEM[kind](name) }));
  });
}

export const classSheetCounts = (rows: readonly ClassRow[]) => ({ lessons: rows.filter((row) => !row.absent).length, absent: rows.filter((row) => row.absent).length });

export function classSavedText({ lessons, absent, attendance }: ClassSaved): string {
  const done = lessons ? `${lessons} ${lessons === 1 ? "aula registrada" : "aulas registradas"}` : "";
  // No AEE, a falta vai para a frequência; na sala comum, não se grava nada, só se diz quem faltou.
  if (attendance) {
    const missed = absent ? `${absent} ${absent === 1 ? "falta" : "faltas"} na frequência do AEE` : "";
    return `Aula da turma salva: ${[done, missed].filter(Boolean).join(" e ")}.`;
  }
  const missed = absent ? `${absent} ${absent === 1 ? "estudante faltou" : "estudantes faltaram"}` : "";
  return lessons ? `Aula da turma salva: ${[done, missed].filter(Boolean).join("; ")}.` : `Nenhuma aula registrada: ${missed}.`;
}
