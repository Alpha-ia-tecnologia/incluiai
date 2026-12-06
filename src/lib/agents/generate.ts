import { db } from "../prisma";
import { activityRow, generateActivityCards, replacementCard, type ActivityCard, type EngineInput } from "../activity-engine";
import { applicableRules } from "../rules";
import { runAiJob } from "./job";
import { activityContextText } from "./context";
import { runActivityAgents } from "./activity-graph";
import type { AgentReport } from "./types";
import type { ActivityContext } from "../pedagogy-rules";

/** Trocar uma sugestão: a recusada, o motivo e os nomes já sugeridos para aquele lugar (as regras não repetem). */
export type Replacing = { context: ActivityContext; title: string; reason: string; suggested: string[] };

/** As três atividades; com `replacing`, só uma, para o lugar da sugestão recusada. */
export async function buildActivityCards(input: EngineInput, report?: AgentReport, replacing?: Replacing): Promise<ActivityCard[]> {
  const { value } = await runAiJob<{ cards: ActivityCard[] }>({
    task: "atividades",
    scope: { student: input.student.id },
    student: input.student.id,
    report,
    run: async (model) => {
      const prisma = await db();
      const entries = await prisma.diaryEntry.findMany({ where: { studentId: input.student.id }, orderBy: { date: "asc" } });
      return runActivityAgents({
        context: activityContextText({ ...input, entries }),
        rules: applicableRules(input.profile),
        taskToleranceMinutes: input.profile.taskToleranceMinutes,
        replacing: replacing ? { title: replacing.title, reason: replacing.reason } : null,
      }, model, { only: replacing?.context });
    },
    rules: () => ({ cards: replacing ? [replacementCard(input, replacing.context, replacing.suggested)] : generateActivityCards(input) }),
  });
  return value.cards;
}

export async function saveSuggestedActivities(studentId: string, objectiveId: string, cards: ActivityCard[], lessonTopic?: string) {
  const prisma = await db();
  return prisma.activity.createManyAndReturn({
    select: { id: true, title: true, context: true },
    data: cards.map((card) => ({ studentId, objectiveId, lessonTopic: lessonTopic?.trim() || null, ...activityRow(card) })),
  });
}
