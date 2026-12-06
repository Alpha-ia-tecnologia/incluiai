"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/server-action";
import { decideObjectiveStep } from "@/lib/step-records";
import { planHref, type PlanNotice } from "@/lib/search-params";
import type { StepDirection } from "@/lib/objective-step";

const STEP_NOTICE: Record<StepDirection, PlanNotice> = { subir: "degrau-subiu", descer: "degrau-desceu", manter: "degrau-mantido" };

/** Subir, descer ou manter o degrau de trabalho, como os registros propuseram; volta ao objetivo com o aviso. */
export async function decideStep(studentId: string, objectiveId: string, direction: StepDirection): Promise<ActionResult> {
  return runAction(async (user) => {
    await decideObjectiveStep(user, studentId, objectiveId, direction);
    redirect(planHref(studentId, STEP_NOTICE[direction], objectiveId));
  });
}
