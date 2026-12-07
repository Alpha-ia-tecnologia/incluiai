"use server";

import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { deleteMeeting, saveMeeting, setAgreementDone } from "@/lib/meetings";
import { runAction, runFormAction } from "@/lib/server-action";

const meetingForm = z.object({
  date: formField.text(10),
  participants: formField.text(),
  agreed: formField.text(),
  step: formField.text(),
  owner: formField.text(),
  due: formField.text(10),
  shared: formField.checkbox(),
  messageId: formField.optionalText(),
});

export async function saveMeetingAction(studentId: string, meetingId: string | null, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, meetingForm, (user, data) => saveMeeting(user, studentId, meetingId, data));
}

export async function deleteMeetingAction(meetingId: string): Promise<ActionResult> {
  return runAction((user) => deleteMeeting(user, meetingId));
}

export async function setAgreementDoneAction(meetingId: string, done: boolean): Promise<ActionResult> {
  return runAction((user) => setAgreementDone(user, meetingId, done));
}
