"use server";

import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { destroySession } from "@/lib/auth";
import { signIn } from "@/lib/account-security";
import { formField, readForm } from "@/lib/form-data";
import { runWithoutSession } from "@/lib/server-action";
import { homeAfterLogin, rememberReturn } from "@/lib/tenant";
import { safeReturnPath } from "@/lib/login-return";

const credentials = z.object({ email: formField.text(), password: z.string().catch(""), lembrar: formField.checkbox() });

export async function login(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runWithoutSession(async () => {
    const { email, password, lembrar } = readForm(formData, credentials);
    const step = await signIn(email, password, { remember: lembrar });
    const returnTo = safeReturnPath(formData.get("voltar"));
    // Com mais um passo (nova senha, duas etapas), o lugar de volta espera num cookie curto.
    if (step) {
      await rememberReturn(returnTo);
      redirect(`/login/${step}`);
    }
    redirect(await homeAfterLogin(returnTo));
  });
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
