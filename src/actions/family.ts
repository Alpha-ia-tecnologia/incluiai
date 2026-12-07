"use server";

import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import { shareWithSchool } from "@/lib/family-share";
import { acknowledgeTold, answerMessage, sendMessage, withdrawMessage } from "@/lib/school-family";
import type { MessageAnswer } from "@/lib/school-family-core";

const shareForm = z.object({ answers: formField.list(80), note: formField.text(1000), achievement: formField.text(), author: formField.text(120) });

export async function tellSchool(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, shareForm, (user, data) => shareWithSchool(user, studentId, data));
}

const messageForm = z.object({
  kind: formField.choice(["recado", "reuniao"], "Escolha entre recado e reunião."),
  text: formField.text(),
  date: formField.text(10),
  time: formField.text(5),
  place: formField.text(),
});

/** A escola manda um recado, ou o convite para uma reunião. */
export async function sendSchoolMessage(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, messageForm, (user, data) => sendMessage(user, studentId, data));
}

export async function withdrawSchoolMessage(messageId: string): Promise<ActionResult> {
  return runAction((user) => withdrawMessage(user, messageId));
}

/** A família responde com um toque: "Ciente", "Vou" ou "Não posso ir". */
export async function answerSchoolMessage(messageId: string, answer: MessageAnswer): Promise<ActionResult> {
  return runAction((user) => answerMessage(user, messageId, answer));
}

export async function markToldSeen(kind: "conquista" | "semana", id: string): Promise<ActionResult> {
  return runAction((user) => acknowledgeTold(user, kind, id, null));
}

const replyForm = z.object({ reply: formField.text() });

export async function replyToFamily(kind: "conquista" | "semana", id: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, replyForm, (user, data) => acknowledgeTold(user, kind, id, data.reply));
}
