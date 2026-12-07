import { brDay, daysBetween } from "./dates.ts";
import { EXIT_REASONS } from "./enrollment.ts";

// Acesso e permanência: quem chega ao AEE, quanto espera, quanto falta e quem sai.

type Period = { start: Date | null; now: Date };
const within = (date: Date, { start, now }: Period) => (!start || date >= start) && date <= now;

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export type AttendanceRow = { schoolId: string; school: string; held: number; absences: number; cancelled: number; /** Dos que eram para acontecer, quantos por cento aconteceram. */ rate: number | null };

/** Frequência do AEE, da menor para a maior. O atendimento cancelado não é falta do estudante. */
export function attendanceBySchool(
  schools: ReadonlyArray<{ id: string; name: string }>,
  students: ReadonlyArray<{ schoolId: string; sessions: ReadonlyArray<{ date: Date; status: string }> }>,
  period: Period,
): AttendanceRow[] {
  return schools
    .map(({ id, name }) => {
      const sessions = students.filter((student) => student.schoolId === id).flatMap((student) => student.sessions).filter((session) => within(session.date, period));
      const count = (status: string) => sessions.filter((session) => session.status === status).length;
      const [held, absences] = [count("realizado"), count("falta")];
      return { schoolId: id, school: name, held, absences, cancelled: count("cancelamento"), rate: held + absences ? Math.round((held / (held + absences)) * 100) : null };
    })
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.school.localeCompare(b.school, "pt-BR"));
}

export type WaitTime = { median: number | null; counted: number; waiting: number };

/** De quem entrou no período: dias do cadastro ao primeiro atendimento e ao primeiro plano. Quem já era atendido antes não entra na conta. */
export function firstSteps(students: ReadonlyArray<{ createdAt: Date; firstSession: Date | null; firstPlan: Date | null }>, period: Period): { entered: number; session: WaitTime; plan: WaitTime } {
  const entered = students.filter((student) => within(student.createdAt, period));
  const wait = (dateOf: (student: (typeof students)[number]) => Date | null): WaitTime => {
    const days = entered.flatMap((student) => {
      const date = dateOf(student);
      return date ? [daysBetween(brDay(student.createdAt), brDay(date))] : [];
    }).filter((value) => value >= 0);
    return { median: median(days), counted: days.length, waiting: entered.filter((student) => !dateOf(student)).length };
  };
  return { entered: entered.length, session: wait((student) => student.firstSession), plan: wait((student) => student.firstPlan) };
}

export function reviewsOnTime(reviews: ReadonlyArray<{ reviewedAt: Date; onTime: boolean }>, period: Period): { total: number; onTime: number } {
  const done = reviews.filter((review) => within(review.reviewedAt, period));
  return { total: done.length, onTime: done.filter((review) => review.onTime).length };
}

export type Movements = { transfers: number; returns: number; exits: number; byReason: { label: string; value: number }[] };

/** O cadastro feito por engano não é uma saída. */
export function movements(events: ReadonlyArray<{ kind: string; date: Date; reason: string | null }>, period: Period): Movements {
  const inPeriod = events.filter((event) => within(event.date, period) && event.reason !== "engano");
  const count = (kind: string) => inPeriod.filter((event) => event.kind === kind).length;
  const exits = inPeriod.filter((event) => event.kind === "saida");
  return {
    transfers: count("transferencia"), returns: count("retorno"), exits: exits.length,
    byReason: EXIT_REASONS.map((reason) => ({ label: reason.label, value: exits.filter((event) => event.reason === reason.value).length })).filter((row) => row.value > 0).sort((a, b) => b.value - a.value),
  };
}
