"use server";

import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { markTrial, requestGuidance, withdrawGuidanceRequest } from "@/lib/guidance";
import type { TrialOutcome } from "@/lib/guidance-core";
import { saveIntersectorReport } from "@/lib/records";
import { runAction, runFormAction } from "@/lib/server-action";

const reportForm = z.object({
  communication: formField.text(),
  accessResources: formField.text(),
  positioning: formField.optionalText(),
  facilitators: formField.text(),
  schoolGuidance: formField.text(),
  strategiesToTry: formField.text(),
  sharedGoals: formField.text(),
});

export async function createIntersectorReport(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, reportForm, async (user, report) => {
    await saveIntersectorReport(user, studentId, report);
  });
}

const requestForm = z.object({ text: formField.text() });

/** A escola pede uma orientação ao terapeuta. */
export async function askTherapist(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, requestForm, (user, data) => requestGuidance(user, studentId, data.text));
}

export async function withdrawTherapistRequest(requestId: string): Promise<ActionResult> {
  return runAction((user) => withdrawGuidanceRequest(user, requestId));
}

/** "Testamos", "Ajudou" ou "Não ajudou", num toque; o mesmo toque desfaz. */
export async function markGuidance(reportId: string, item: string, outcome: TrialOutcome): Promise<ActionResult> {
  return runAction((user) => markTrial(user, reportId, item, outcome));
}
