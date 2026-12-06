"use server";

import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import { deleteDiaryEntry, recordHomeActivity, saveDiaryEntry, savedLesson, updateDiaryEntry } from "@/lib/records";
import { lessonStepProposal } from "@/lib/step-records";
import { diaryNoticeHref } from "@/lib/search-params";
import { supportFromInput, type SavedLesson } from "@/lib/lesson-log";

const diaryForm = z.object({
  objectiveId: formField.text(64),
  activityId: formField.text(64),
  participation: formField.text(20),
  supportLevel: z.unknown().transform(supportFromInput),
  criterionMet: formField.text(20),
  note: formField.text(),
  whatWorked: formField.text(),
  recommendation: formField.text(),
  authorRole: formField.text(60),
  // Página aberta antes do campo existir: sem ele, a aula é de hoje.
  lessonDay: formField.optionalText(10),
  attendance: formField.optionalText(20),
  reason: formField.optionalText(300),
});

export async function createDiaryEntry(studentId: string, formData: FormData): Promise<ActionResult<SavedLesson>> {
  return runFormAction(formData, diaryForm, async (user, entry) => {
    const saved = await saveDiaryEntry(user, studentId, entry);
    if (saved.attendance && saved.attendance !== "realizado") return { objectiveId: null, steps: null, attendance: saved.attendance, day: saved.day };
    const [lesson, proposal] = await Promise.all([savedLesson(user, studentId, saved.objectiveId), lessonStepProposal(studentId, saved.objectiveId)]);
    return { ...lesson, attendance: saved.attendance, day: saved.day, proposal };
  });
}

// Corrigir e excluir: só quem registrou, por alguns dias; depois volta ao histórico com o aviso.
export async function correctDiaryEntry(studentId: string, entryId: string, formData: FormData): Promise<ActionResult<SavedLesson>> {
  return runFormAction(formData, diaryForm, async (user, entry) => {
    await updateDiaryEntry(user, studentId, entryId, entry);
    redirect(diaryNoticeHref(studentId, "corrigido", entryId));
  });
}

export async function removeDiaryEntry(studentId: string, entryId: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await deleteDiaryEntry(user, studentId, entryId);
    redirect(diaryNoticeHref(studentId, "excluido"));
  });
}

export async function markHomeActivityDone(activityId: string): Promise<ActionResult> {
  return runAction((user) => recordHomeActivity(user, activityId));
}
