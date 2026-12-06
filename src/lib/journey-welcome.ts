import { brDay } from "./dates.ts";

// Boas-vindas são do primeiro dia: o bloco grande do Início (e o da terapeuta) aparece
// no dia da primeira visita e some sozinho no dia seguinte, sem esperar o "Agora não".
// Some antes se a pessoa começa ou dispensa, e nunca aparece com a jornada concluída.
// Depois a jornada fica no cartão discreto (Primeiros passos, ou a faixa da terapeuta).
export function showsWelcome({ welcomed, completed, total, firstSeen, now }: {
  welcomed: boolean;
  completed: number;
  total: number;
  /** A primeira visita à página (a marca da jornada); null antes de gravada. */
  firstSeen: Date | null;
  now: Date;
}): boolean {
  if (welcomed) return false;
  if (total > 0 && completed >= total) return false;
  return !firstSeen || brDay(firstSeen) === brDay(now);
}
