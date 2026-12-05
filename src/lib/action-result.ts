import { z } from "zod/v4";
import { UserError, type Problem } from "./user-error.ts";

export type ActionResult<T = void> =
  | { ok: true; value: T; message?: string }
  | { ok: false; message: string; problems?: Problem[] };

type ActionFailure = Extract<ActionResult<never>, { ok: false }>;

export const SESSION_ENDED = "Sua sessão terminou. Entre de novo para continuar.";
const UNEXPECTED_INPUT = "Alguns campos vieram em formato inesperado. Atualize a página e tente de novo.";
export const FALLBACK = "Não foi possível concluir agora. Tente de novo em instantes.";
// A resposta do servidor não chegou (internet caiu): não dá para saber se gravou, e o que foi escrito continua na tela.
export const NO_CONNECTION = "Não foi possível confirmar o salvamento: a conexão falhou. O que você escreveu continua aqui; confira a internet e tente de novo.";

export function failureOf(error: unknown): ActionFailure | null {
  if (error instanceof UserError) return { ok: false, message: error.message, problems: error.problems };
  if (error instanceof z.ZodError) return { ok: false, message: UNEXPECTED_INPUT };
  return null;
}
