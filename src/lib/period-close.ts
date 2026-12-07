// Fechamento do período: cada estudante e a situação do relatório do semestre.
import { brDay, brYmd } from "./dates.ts";

export type ClosePeriod = { key: string; label: string; start: string; end: string };

function semester(year: number, half: 1 | 2): ClosePeriod {
  return half === 1
    ? { key: `${year}-1`, label: `1º semestre de ${year}`, start: `${year}-01-01`, end: `${year}-06-30` }
    : { key: `${year}-2`, label: `2º semestre de ${year}`, start: `${year}-07-01`, end: `${year}-12-31` };
}

/** O semestre atual e os três anteriores, do mais novo para o mais antigo. */
export function closePeriods(today: Date = new Date()): ClosePeriod[] {
  const { year, month } = brYmd(today);
  const index = year * 2 + (month <= 6 ? 0 : 1);
  return [0, 1, 2, 3].map((back) => semester(Math.floor((index - back) / 2), (index - back) % 2 === 0 ? 1 : 2));
}

/** O período do endereço; sem ele, o atual. Em janeiro e julho a escola ainda fecha o semestre que acabou. */
export function findPeriod(key: string, today: Date = new Date()): ClosePeriod {
  const periods = closePeriods(today);
  return periods.find((period) => period.key === key) ?? periods[[1, 7].includes(brYmd(today).month) ? 1 : 0];
}

export type CloseReport = { id: string; status: string; periodEnd: Date; createdAt: Date; familyOpenedAt: Date | null };

/** O relatório do estudante no período: o que termina dentro dele. Com mais de um, o que termina por último; no empate, o validado e depois o mais novo. */
export function reportFor<T extends CloseReport>(reports: readonly T[], period: Pick<ClosePeriod, "start" | "end">): T | null {
  const day = (report: T) => brDay(report.periodEnd);
  const inside = reports.filter((report) => day(report) >= period.start && day(report) <= period.end);
  const done = (report: T) => (report.status === "validado" ? 1 : 0);
  return [...inside].sort((a, b) => day(b).localeCompare(day(a)) || done(b) - done(a) || b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}

/** Na ordem do trabalho: o que falta fazer primeiro. */
export const CLOSE_STATES = [
  { key: "sem_relatorio", label: "Sem relatório", kind: "todo" },
  { key: "rascunho", label: "Rascunho", kind: "doing" },
  { key: "validado", label: "Validado", kind: "done" },
  { key: "aberto", label: "Aberto pela família", kind: "done" },
] as const;
export type CloseState = (typeof CLOSE_STATES)[number]["key"];

export function closeState(report: Pick<CloseReport, "status" | "familyOpenedAt"> | null): CloseState {
  if (!report) return "sem_relatorio";
  if (report.status !== "validado") return "rascunho";
  return report.familyOpenedAt ? "aberto" : "validado";
}

export function closeTotals(states: readonly CloseState[]): Record<CloseState, number> {
  return Object.fromEntries(CLOSE_STATES.map(({ key }) => [key, states.filter((state) => state === key).length])) as Record<CloseState, number>;
}
