import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod/v4";
import { getAccountUser, getCurrentUser, type SessionUser } from "./auth";
import { FALLBACK, SESSION_ENDED, failureOf, type ActionResult } from "./action-result";
import { readForm } from "./form-data";
import { noteWriteBy } from "./own-writes";
import { UserError } from "./user-error";

export async function runWithoutSession<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    unstable_rethrow(error);
    const failure = failureOf(error);
    if (failure) return failure;
    console.error("[ação] falhou:", error);
    return { ok: false, message: FALLBACK };
  }
}

type Work<T> = (user: SessionUser) => Promise<T>;

// Quem está na sessão se descobre dentro do runWithoutSession: num município suspenso, é aí que a
// plataforma recusa, e a recusa volta como mensagem do formulário.
const withUser = <T>(load: () => Promise<SessionUser | null>, work: Work<T>): Promise<ActionResult<T>> =>
  runWithoutSession(async () => {
    const user = await load();
    if (!user) throw new UserError(SESSION_ENDED);
    try {
      return await work(user);
    } finally {
      noteWriteBy(user.id);
    }
  });

export async function runAction<T>(work: Work<T>): Promise<ActionResult<T>> {
  return withUser(getCurrentUser, work);
}

/** A própria conta (senha, duas etapas): vale também para quem administra a plataforma. */
export async function runAccountAction<T>(work: Work<T>): Promise<ActionResult<T>> {
  return withUser(getAccountUser, work);
}

export function runFormAction<S extends z.ZodObject, T>(formData: FormData, schema: S, work: (user: SessionUser, data: z.output<S>) => Promise<T>): Promise<ActionResult<T>> {
  return runAction((user) => work(user, readForm(formData, schema)));
}

export function runAccountFormAction<S extends z.ZodObject, T>(formData: FormData, schema: S, work: (user: SessionUser, data: z.output<S>) => Promise<T>): Promise<ActionResult<T>> {
  return runAccountAction((user) => work(user, readForm(formData, schema)));
}
