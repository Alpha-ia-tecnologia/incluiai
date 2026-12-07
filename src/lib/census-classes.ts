import { UNNAMED_CLASS, type CensusClass } from "./educacenso.ts";
import { GRADES_BY_STAGE } from "./form-options.ts";

// As turmas de classe comum que o arquivo do Censo já traz: poupam a escola de cadastrar uma por uma.

export type ClassFromCensus = { name: string; gradeYear: string | null; shift: string | null };

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[ºª°]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

const GRADES = [...GRADES_BY_STAGE.educacao_infantil, ...GRADES_BY_STAGE.anos_iniciais, ...GRADES_BY_STAGE.anos_finais].map((grade) => ({ grade, start: plain(grade) }));

const HOUR = 60;

/** Pelo dia de aula mais longo: sete horas ou mais é integral; o resto, pela hora em que começa. */
function shiftOf(schedule: CensusClass["schedule"]): string | null {
  const [start, end] = schedule.reduce((longest, day) => (day[1] - day[0] > longest[1] - longest[0] ? day : longest), [0, 0]);
  if (end <= start) return null;
  if (end - start >= 7 * HOUR) return "integral";
  if (start < 11.5 * HOUR) return "manha";
  return start < 17 * HOUR ? "tarde" : "noite";
}

function gradeOf(name: string): string | null {
  const text = plain(name);
  if (/\bEJA\b|\bMULTI/.test(text)) return null;
  const found = GRADES.find(({ start }) => new RegExp(`^${start}\\b`).test(text));
  return found && !/\d/.test(text.slice(found.start.length)) ? found.grade : null;
}

export function censusClasses(classes: CensusClass[]): ClassFromCensus[] {
  const byName = new Map<string, ClassFromCensus>();
  for (const { name, isRegular, schedule } of classes) {
    if (isRegular && name !== UNNAMED_CLASS && !byName.has(plain(name))) byName.set(plain(name), { name, gradeYear: gradeOf(name), shift: shiftOf(schedule) });
  }
  return [...byName.values()];
}

/** As que a escola ainda não tem. */
export function missingClasses(classes: ClassFromCensus[], current: { name: string }[]): ClassFromCensus[] {
  const known = new Set(current.map((item) => plain(item.name)));
  return classes.filter((item) => !known.has(plain(item.name)));
}

export const classOf = (classes: ClassFromCensus[], className: string): ClassFromCensus | null => classes.find((item) => plain(item.name) === plain(className)) ?? null;
