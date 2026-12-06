"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/server-action";
import { discardDraft, storeDraft } from "@/lib/form-drafts";
import { draftFields, isDraftKind, type DraftFields } from "@/lib/form-draft";
import { safeReturnPath } from "@/lib/login-return";
import { UserError } from "@/lib/user-error";

/** Rascunho automático (components/draft-autosave.tsx): guarda o que o formulário enviaria. */
export async function saveFormDraft(studentId: string, kind: string, fields: DraftFields): Promise<ActionResult<{ savedAt: string }>> {
  return runAction(async (user) => {
    if (!isDraftKind(kind)) throw new UserError("Rascunho desconhecido.");
    const clean = draftFields(Object.entries(fields ?? {}).flatMap(([name, values]) => (Array.isArray(values) ? values.map((value): [string, unknown] => [name, value]) : [])));
    const savedAt = await storeDraft(user, studentId, kind, clean);
    return { savedAt: savedAt.toISOString() };
  });
}

/** "Descartar o rascunho": volta ao que estava salvo, na mesma página. */
export async function discardFormDraft(studentId: string, kind: string, back: string): Promise<ActionResult> {
  return runAction(async (user) => {
    if (!isDraftKind(kind)) throw new UserError("Rascunho desconhecido.");
    await discardDraft(user, studentId, kind);
    redirect(safeReturnPath(back) ?? `/estudantes/${studentId}`);
  });
}
