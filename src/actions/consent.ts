"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/server-action";
import { setStudentConsent } from "@/lib/consent";
import { recordPaperConsent, setPaperConsentEnabled } from "@/lib/paper-consents";
import { UserError } from "@/lib/user-error";

export async function setFamilyConsent(studentId: string, field: string, value: boolean): Promise<ActionResult> {
  return runAction((user) => setStudentConsent(user, studentId, field, value));
}

const isOn = (formData: FormData, name: string) => formData.get(name) === "on";
const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

export async function recordPaperConsentAction(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    await recordPaperConsent(user, studentId, {
      aiUse: isOn(formData, "aiUse"), therapistLink: isOn(formData, "therapistLink"), card: isOn(formData, "card"),
      guardianName: text(formData, "guardianName"), signedAt: text(formData, "signedAt"),
    }, formData.get("arquivo"));
    redirect(`/estudantes/${studentId}/autorizacao?aviso=registrado`);
  });
}

export async function setPaperConsentAction(enabled: boolean, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    if (enabled && !isOn(formData, "conferido")) throw new UserError("Confirme que o termo foi conferido antes de liberar.");
    await setPaperConsentEnabled(user, enabled);
    revalidatePath("/configuracoes/autorizacoes");
  });
}
