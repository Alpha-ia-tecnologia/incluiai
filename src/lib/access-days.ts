import { brDay } from "./dates.ts";

// "Quem acessou os dados" para a família ler: por dia e por pessoa, sem repetir a mesma página.

type Log = { createdAt: Date; actor: string; role: string; action: string; detail: string | null };
export type AccessPerson = { actor: string; role: string; actions: { action: string; details: string[] }[] };
export type AccessDay = { day: string; people: AccessPerson[] };

export function accessDays(logs: readonly Log[]): AccessDay[] {
  const days = new Map<string, Map<string, AccessPerson>>();
  for (const log of [...logs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const day = brDay(log.createdAt);
    const people = days.get(day) ?? new Map<string, AccessPerson>();
    days.set(day, people);
    const key = `${log.role} ${log.actor}`;
    const person = people.get(key) ?? { actor: log.actor, role: log.role, actions: [] };
    people.set(key, person);
    let group = person.actions.find((item) => item.action === log.action);
    if (!group) person.actions.push((group = { action: log.action, details: [] }));
    if (log.detail && !group.details.includes(log.detail)) group.details.push(log.detail);
  }
  return [...days].map(([day, people]) => ({ day, people: [...people.values()] }));
}
