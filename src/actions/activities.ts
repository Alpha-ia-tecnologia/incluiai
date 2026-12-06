"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import { decideActivity } from "@/lib/records";
import { adjustActivity, generateActivities, generateClassActivities, replaceActivity, reuseActivity } from "@/lib/activities";
import { ADJUST_LIMITS, linesOf } from "@/lib/activity-adjust";
import { activitiesBatchHref, activityNoticeHref } from "@/lib/search-params";
import { GENERATE_IMAGES_FIELD } from "@/lib/form-options";

const activityRequest = z.object({ objectiveId: formField.text(), lessonTopic: formField.text(), [GENERATE_IMAGES_FIELD]: formField.checkbox() });

export async function generateActivitiesAction(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, activityRequest, async (user, data) => {
    await generateActivities(user, studentId, { objectiveId: data.objectiveId, lessonTopic: data.lessonTopic, withImages: data[GENERATE_IMAGES_FIELD] });
  });
}

export async function acceptActivity(studentId: string, activityId: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await decideActivity(user, studentId, activityId, "aceita");
  });
}

const decline = z.object({ reason: formField.text(300), intent: formField.text(20) });

/** "Esta sugestão não serve": trocar por outra para o mesmo lugar, ou só rejeitar, com o motivo. */
export async function declineActivity(studentId: string, activityId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, decline, async (user, data) => {
    if (data.intent !== "trocar") {
      await decideActivity(user, studentId, activityId, "rejeitada", data.reason);
      return;
    }
    const replacement = await replaceActivity(user, studentId, activityId, data.reason);
    revalidatePath(`/estudantes/${studentId}/atividades`);
    redirect(activityNoticeHref(studentId, "trocada", replacement));
  });
}

const lines = (value: string) => linesOf(value).slice(0, ADJUST_LIMITS.lines + 1).map((line) => line.slice(0, ADJUST_LIMITS.line));
const adjusted = z.object({
  title: formField.text(ADJUST_LIMITS.title),
  durationMinutes: formField.text(4),
  steps: formField.text(8000),
  materials: formField.text(8000),
  responseForm: formField.text(ADJUST_LIMITS.text),
  successCriterion: formField.text(ADJUST_LIMITS.text),
  planB: formField.text(ADJUST_LIMITS.text),
});

export async function adjustActivityAction(studentId: string, activityId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, adjusted, async (user, data) => {
    await adjustActivity(user, studentId, activityId, {
      title: data.title,
      durationMinutes: /^\d+$/.test(data.durationMinutes) ? Number(data.durationMinutes) : Number.NaN,
      materials: lines(data.materials),
      steps: lines(data.steps),
      responseForm: data.responseForm,
      successCriterion: data.successCriterion,
      planB: data.planB,
    });
    revalidatePath(`/estudantes/${studentId}/atividades`);
    redirect(activityNoticeHref(studentId, "ajustada", activityId));
  });
}

export async function reuseActivityAction(studentId: string, activityId: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await reuseActivity(user, studentId, activityId);
    revalidatePath(`/estudantes/${studentId}/atividades`);
    redirect(activityNoticeHref(studentId, "de-novo", activityId));
  });
}

const classRequest = z.object({ turma: formField.text(), lessonTopic: formField.text() });

export async function generateBatchForClass(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, classRequest, async (user, data) => {
    const [schoolId = "", className = ""] = data.turma.split("|");
    const students = await generateClassActivities(user, schoolId, className, data.lessonTopic);
    revalidatePath("/estudantes");
    redirect(activitiesBatchHref(students.length));
  });
}
