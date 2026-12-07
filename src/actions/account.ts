"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { getPendingLogin, setDeviceRemembered } from "@/lib/auth";
import * as security from "@/lib/account-security";
import { redeemInvite } from "@/lib/account-invites";
import { redeemPasswordReset, requestPasswordReset } from "@/lib/password-reset";
import { formField, readForm } from "@/lib/form-data";
import { runAccountFormAction, runAction, runWithoutSession } from "@/lib/server-action";
import { revalidateAccount } from "@/lib/invalidate";
import { homeAfterLogin } from "@/lib/tenant";

const newPassword = z.object({ password: z.string().catch(""), confirm: z.string().catch("") });
const passwordChange = newPassword.extend({ current: z.string().catch("") });

export async function setPasswordAtLogin(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runWithoutSession(async () => {
    const pending = await getPendingLogin();
    if (!pending) redirect("/login");
    if (!pending.user.mustChangePassword) redirect("/login/duas-etapas");
    const next = await security.createOwnPassword(pending, readForm(formData, newPassword));
    redirect(next ? `/login/${next}` : await homeAfterLogin());
  });
}

/** A carta de acesso: cria a senha e manda para a entrada (a pessoa ainda passa pelas duas etapas, quando há). */
export async function acceptInvite(token: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runWithoutSession(async () => {
    await redeemInvite(token, readForm(formData, newPassword));
    redirect("/login?aviso=senha-criada");
  });
}

const resetRequest = z.object({ email: formField.text(200) });

/** Senha esquecida: o pedido do e-mail com o endereço para criar outra. */
export async function askPasswordReset(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runWithoutSession(() => requestPasswordReset(readForm(formData, resetRequest).email));
}

/** Senha esquecida: a senha nova, pelo endereço que chegou no e-mail. */
export async function acceptPasswordReset(token: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runWithoutSession(async () => {
    await redeemPasswordReset(token, readForm(formData, newPassword));
    redirect("/login?aviso=senha-criada");
  });
}

/** "Lembrar neste celular", na conta da família. */
export async function rememberDevice(remembered: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await setDeviceRemembered(remembered);
    revalidatePath("/", "layout");
  });
}

export async function changeOwnPassword(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAccountFormAction(formData, passwordChange, async (user, data) => {
    await security.changeOwnPassword(user, data);
    revalidateAccount();
  });
}
