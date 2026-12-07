"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import * as accounts from "@/lib/accounts";
import { formField } from "@/lib/form-data";
import { createAccessLetters as createLetters, type AccessLetter } from "@/lib/account-invites";
import { ACCOUNT_UPLOAD } from "@/lib/account-import";
import { roleLabel } from "@/lib/roles";
import { runAction, runFormAction } from "@/lib/server-action";
import type { SheetPreview } from "@/lib/sheet-view";
import { readUploadedText, requiredUpload } from "@/lib/uploads";

const accountForm = z.object({ name: formField.text(), email: formField.text(), role: formField.text(), schoolId: formField.optionalText(), studentIds: formField.list() });

export async function createAccount(formData: FormData): Promise<ActionResult<accounts.CreatedAccount>> {
  return runFormAction(formData, accountForm, async (manager, input) => {
    const created = await accounts.createAccount(manager, input);
    revalidatePath("/usuarios");
    return created;
  });
}

export async function updateAccount(id: string, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, accountForm, async (manager, input) => {
    await accounts.updateAccount(manager, id, input);
    revalidatePath("/usuarios");
    revalidatePath(`/usuarios/${id}`);
  });
}

export async function resetAccountPassword(id: string): Promise<ActionResult<string>> {
  return runAction(async (manager) => {
    const password = await accounts.resetAccountPassword(manager, id);
    revalidatePath(`/usuarios/${id}`);
    return password;
  });
}

export async function resetAccountTwoFactor(id: string): Promise<ActionResult> {
  return runAction(async (manager) => {
    await accounts.resetAccountTwoFactor(manager, id);
    revalidatePath(`/usuarios/${id}`);
  });
}

export async function setAccountActive(id: string, active: boolean): Promise<ActionResult> {
  return runAction(async (manager) => {
    await accounts.setAccountActive(manager, id, active);
    revalidatePath("/usuarios");
    revalidatePath(`/usuarios/${id}`);
  });
}

const sheetForm = z.object({ intent: formField.text(20), csv: z.string().default("") });

const accountPreview = ({ ready, existing, invalid }: accounts.AccountSheet, csv: string): SheetPreview => ({
  csv, existing: existing.map(({ line, name }) => ({ line, name })), invalid: invalid.map(({ line, name, errors }) => ({ line, name, errors })),
  ready: ready.map(({ line, name, values }) => ({ line, name, detail: `${roleLabel(values!.role)} · ${values!.email}` })),
});

export async function importAccounts(_previous: unknown, formData: FormData): Promise<ActionResult<SheetPreview>> {
  return runFormAction(formData, sheetForm, async (manager, form) => {
    if (form.intent === "importar") {
      const sheet = await accounts.importAccountSheet(manager, form.csv);
      revalidatePath("/usuarios");
      return { ...accountPreview(sheet, form.csv), imported: sheet.ready.length };
    }
    const text = await readUploadedText(requiredUpload(formData.get("file"), ACCOUNT_UPLOAD));
    return accountPreview(await accounts.checkAccountSheet(manager, text), text);
  });
}

const lettersForm = z.object({ ids: formField.list() });

// Sem revalidar: a lista já mostra as cartas, e os códigos só existem nesta resposta.
export async function createAccessLetters(_previous: unknown, formData: FormData): Promise<ActionResult<AccessLetter[]>> {
  return runFormAction(formData, lettersForm, (manager, { ids }) => createLetters(manager, ids));
}
