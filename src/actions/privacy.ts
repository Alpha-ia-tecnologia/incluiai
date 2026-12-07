"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { answerPrivacyRequest, createPrivacyRequest, eliminateStudentData, savePrivacySettings } from "@/lib/privacy";
import { runFormAction } from "@/lib/server-action";

const requestForm = z.object({ kind: formField.text(20), text: formField.text(1000), askedBy: formField.text(120) });

export async function askAboutData(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, requestForm, (user, data) => createPrivacyRequest(user, studentId, data));
}

const answerForm = z.object({ outcome: formField.text(20), text: formField.text(1000) });

export async function answerDataRequest(requestId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, answerForm, async (user, data) => {
    await answerPrivacyRequest(user, requestId, data);
    revalidatePath("/privacidade");
  });
}

const settingsForm = z.object({
  dpoName: formField.text(120), dpoEmail: formField.text(160), dpoPhone: formField.text(40), privacyNotice: formField.text(4000),
  requestDays: formField.text(4), guardYears: formField.text(4),
});

export async function savePrivacyNotice(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, settingsForm, async (user, data) => {
    await savePrivacySettings(user, data);
    revalidatePath("/privacidade", "layout");
    revalidatePath("/aviso-de-privacidade");
  });
}

const eliminateForm = z.object({ name: formField.text(200) });

export async function eliminateData(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, eliminateForm, async (user, data) => {
    await eliminateStudentData(user, studentId, data.name);
    redirect("/privacidade?aviso=eliminado#encerrados");
  });
}
