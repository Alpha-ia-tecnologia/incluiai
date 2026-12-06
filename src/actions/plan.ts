"use server";

import { redirect } from "next/navigation";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import { addPlanObjective, adjustPlanObjective, closeStudentPlan, createStudentPlan, reviewStudentPlan, savePlanDocuments, setObjectiveStatus } from "@/lib/records";
import { planDocumentsFromForm } from "@/lib/plan-documents";
import { discardDraft } from "@/lib/form-drafts";
import { planHref } from "@/lib/search-params";
import { OBJECTIVE_FOLLOWERS } from "@/lib/scale";

const newPlanForm = z.object({ initialSituation: formField.text(), reviewDate: formField.text(10) });

export async function createPlan(studentId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, newPlanForm, async (user, data) => {
    const carryObjectives = formData.getAll("carry").filter((value): value is string => typeof value === "string" && Boolean(value));
    await createStudentPlan(user, studentId, { ...data, documents: planDocumentsFromForm((name) => formData.get(name)), carryObjectives });
    // Salvo de verdade: o rascunho automático do plano novo some.
    await discardDraft(user, studentId, "plano");
    redirect(planHref(studentId, "salvo"));
  });
}

const objectiveForm = z.object({
  action: formField.text(),
  condition: formField.text(),
  criterion: formField.text(),
  deadlineWeeks: z.coerce.number().int().min(1).max(52).default(6),
  currentSupport: z.coerce.number().int().min(0).max(5).default(2),
  targetSupport: z.coerce.number().int().min(0).max(5).optional(),
  dimension: formField.text(40),
  bnccCode: formField.text(20),
  followedBy: formField.choice(OBJECTIVE_FOLLOWERS, "Escolha quem acompanha o objetivo."),
});

export async function createObjective(studentId: string, planId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, objectiveForm, async (user, data) => {
    const objectiveId = await addPlanObjective(user, studentId, planId, {
      ...data,
      dimension: data.dimension || "comunicacao",
      targetSupport: data.targetSupport ?? Math.max(0, data.currentSupport - 1),
    });
    // Vindo da sondagem, volta ao plano sem a sugestão, com o aviso no objetivo novo.
    if (formData.get("origem") === "sondagem") redirect(planHref(studentId, "objetivo", objectiveId));
  });
}

export async function markObjectiveStatus(studentId: string, objectiveId: string, status: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await setObjectiveStatus(user, studentId, objectiveId, status);
    redirect(planHref(studentId, status === "alcancado" ? "alcancado" : status === "ativo" ? "reativado" : "revisao", objectiveId));
  });
}

const adjustForm = objectiveForm.omit({ deadlineWeeks: true }).extend({ dueDay: formField.text(10) });

/** Ajustar o objetivo; vindo da revisão ("Ajustar e voltar a trabalhar"), ele volta a ser trabalhado. */
export async function adjustObjective(studentId: string, objectiveId: string, reactivate: boolean, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, adjustForm, async (user, data) => {
    await adjustPlanObjective(user, studentId, objectiveId, {
      ...data,
      dimension: data.dimension || "comunicacao",
      targetSupport: data.targetSupport ?? Math.max(0, data.currentSupport - 1),
      reactivate,
    });
    redirect(planHref(studentId, "ajustado", objectiveId));
  });
}

const reviewForm = z.object({ summary: formField.text(), nextReviewDate: formField.text(10) });

/** Revisão guiada: as escolhas vêm nos campos `decisao-<objetivo>`, e o texto é o que mais a equipe decidiu. */
export async function reviewPlan(studentId: string, planId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, reviewForm, (user, data) => reviewStudentPlan(user, studentId, planId, {
    notes: data.summary,
    nextReviewDate: data.nextReviewDate,
    choice: (name) => {
      const value = formData.get(name);
      return typeof value === "string" ? value : null;
    },
  }));
}

export async function updatePlanDocuments(studentId: string, planId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    await savePlanDocuments(user, studentId, planId, planDocumentsFromForm((name) => formData.get(name)));
    await discardDraft(user, studentId, "plano-documentos");
  });
}

const closeForm = z.object({ reason: formField.text() });

export async function closePlan(studentId: string, planId: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, closeForm, async (user, data) => {
    await closeStudentPlan(user, studentId, planId, data.reason);
    redirect(planHref(studentId, "encerrado"));
  });
}
