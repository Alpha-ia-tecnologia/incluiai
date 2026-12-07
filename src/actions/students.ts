"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import { createStudent } from "@/lib/students";
import * as enrollments from "@/lib/enrollments";
import { YEAR_TURN_CHOICES, yearTurnHref } from "@/lib/enrollment";
import { parseClassKey } from "@/lib/class-lessons";
import { UserError } from "@/lib/user-error";
import { plural } from "@/lib/format";

const studentForm = z.object({
  schoolId: formField.text(64),
  name: formField.text(),
  birthDate: formField.text(10),
  stage: formField.text(60),
  gradeYear: formField.text(),
  className: formField.text(),
  shift: formField.text(),
  guardianName: formField.text(),
  guardianPhone: formField.text(),
  aeeFrequency: formField.text(),
  accessibilityNotes: formField.text(),
  supportProfessional: formField.checkbox(),
});

export async function createStudentAction(formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, studentForm, async (user, { schoolId, ...fields }) => {
    const student = await createStudent(user, schoolId, fields);
    redirect(`/estudantes/${student.id}`);
  });
}

const registryForm = studentForm.omit({ schoolId: true });

export async function updateStudentAction(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, registryForm, (user, fields) => enrollments.updateStudent(user, studentId, fields));
}

const textReader = (formData: FormData) => (name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

export async function completeRegistriesAction(_previous: unknown, formData: FormData): Promise<ActionResult<string>> {
  const result = await runAction(async (user) => {
    const { saved, left } = await enrollments.completeRegistries(user, textReader(formData));
    revalidatePath("/estudantes/completar");
    return `${plural(saved, "cadastro salvo", "cadastros salvos")}. ${left ? `${left === 1 ? "Falta" : "Faltam"} ${left}.` : "Nenhum cadastro a completar."}`;
  });
  return result.ok ? { ...result, message: result.value } : result;
}

export async function transferStudentAction(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    await enrollments.transferStudent(user, studentId, textReader(formData)("toSchoolId"));
    redirect("/estudantes?aviso=transferido");
  });
}

export async function closeEnrollmentAction(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    const read = textReader(formData);
    await enrollments.closeEnrollment(user, studentId, { reason: read("reason"), note: read("note"), date: read("date") });
    redirect(`/estudantes/${studentId}/cadastro?aviso=encerrado`);
  });
}

export async function reopenEnrollmentAction(studentId: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await enrollments.reopenEnrollment(user, studentId);
    redirect(`/estudantes/${studentId}/cadastro?aviso=retomado`);
  });
}

export async function turnYearAction(classKey: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    const key = parseClassKey(classKey);
    if (!key) throw new UserError("Turma não encontrada.", "not_found");
    const read = textReader(formData);
    const rows = [...formData.keys()].filter((name) => name.startsWith("escolha-")).map((name) => {
      const studentId = name.slice("escolha-".length);
      const choice = YEAR_TURN_CHOICES.find((item) => item === read(name)) ?? "depois";
      return { studentId, choice, from: read(`de-${studentId}`) };
    });
    const counts = await enrollments.turnYear(user, key, { className: read("className"), shift: read("shift") }, rows);
    revalidatePath("/cadastros", "layout");
    if (!Object.values(counts).some(Boolean)) throw new UserError("Escolha o que acontece com pelo menos um estudante.");
    redirect(yearTurnHref(classKey, counts));
  });
}
