import Link from "next/link";
import { cache } from "react";
import { db } from "@/lib/prisma";
import { focusObjective, stepsFor } from "@/lib/support-steps";
import { JOURNEY_SELECT, getStudentNextStep, journeyFacts } from "@/lib/student-journey";
import { nextActions, studentSituation, trailMarks } from "@/lib/student-situation";
import { SupportSteps, TrendChip } from "@/components/viz/support-steps";
import { HEAD_PART } from "@/components/student-head-parts";

// O que o cabeçalho da ficha mostra para quem acompanha: os próximos passos, a
// situação mais urgente, a marca de cada aba da trilha e os degraus de apoio do
// objetivo em foco. Três consultas, uma vez por ficha aberta: o cabeçalho e o
// Resumo leem o mesmo resultado.
export const loadRecordHead = cache(async (studentId: string, status: string) => {
  const prisma = await db();
  const [row, plans, entries] = await Promise.all([
    prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: JOURNEY_SELECT }),
    prisma.plan.findMany({
      where: { studentId, status: "ativo" },
      select: { status: true, reviewDate: true, createdAt: true, objectives: { where: { status: "ativo" }, orderBy: { createdAt: "asc" }, select: { id: true, action: true, targetSupport: true, status: true } } },
    }),
    prisma.diaryEntry.findMany({ where: { studentId }, select: { id: true, date: true, supportLevel: true, participation: true, objectiveId: true } }),
  ]);
  const facts = { id: studentId, ...journeyFacts(row) };
  const next = getStudentNextStep(facts);
  const objectives = plans.flatMap((plan) => plan.objectives);
  const trends = objectives.map((objective) => ({ objectiveId: objective.id, trend: stepsFor(objective, entries).trend.trend }));
  const situation = studentSituation({ status, facts, next, plans, entries, trends });
  const marks = trailMarks({ facts, next, plans, entries });
  const actions = nextActions({ facts, next, plans, entries });
  const focus = focusObjective(objectives, entries);
  const data = focus ? stepsFor(focus, entries) : null;
  const signature = focus && data ? (
    <Link
      href={`/estudantes/${studentId}/linha-do-tempo#objetivo-${focus.id}`}
      title={`Evolução: ${focus.action}`}
      className={`${HEAD_PART.detail} flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-2 hover:bg-surface-muted max-sm:hidden`}
    >
      <span className="sr-only">Evolução do objetivo em foco: </span>
      <SupportSteps data={data} size="mini" name={focus.action} />
      <span className="max-2xl:hidden"><TrendChip reading={data.trend} /></span>
    </Link>
  ) : null;
  // No celular, no lugar dos degraus: só o selo de tendência do objetivo em foco, embaixo do nome
  // (sem link, para não pedir uma linha de 44 px; a Evolução está nas abas).
  const trend = focus && data ? <p className="mt-1 sm:hidden"><TrendChip reading={data.trend} /></p> : null;
  return { next, actions, situation, marks, signature, trend };
});
